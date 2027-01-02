import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { AppError } from "../middleware/error.middleware";
import { isBDRole, type AuthUser } from "./auth.service";
import { bdDelivery, unlinkedBDRequirements } from "./bd-delivery";
import { bdAgreements } from "./bd-agreements";
import { ownerAt } from "./bd-owner";
import { bdPerformance } from "./bd-performance";
import { clientLinks, clientKey } from "./client-aliases";
import { jobService } from "./job.service";
import { prisma } from "./prisma.service";

const stateKey = "business-development:v1";
const stages = ["Prospect identified", "Contact initiated", "Discussion scheduled", "Proposal shared",
  "Commercial negotiation", "Agreement pending", "Client onboarded", "Business generated", "Dormant", "Lost"] as const;
const stage = z.enum(stages);
const name = z.string().trim().min(1).max(160);
const short = z.string().trim().max(500);
const note = z.string().trim().min(1).max(4000);
const date = z.iso.date();
const accountId = z.string().min(1).max(250);
const website = short.refine(value => !value || !!domain(value), "Enter a company website.");
const details = {
  ownerId: z.string().trim().max(160), industry: short, website, location: short, nextAction: short,
  expectedClose: z.union([date, z.literal("")]), stage, lostReason: short
};
const contactFields = {
  name, title: short, email: z.union([z.email().max(254), z.literal("")]),
  phone: z.string().trim().max(50), decisionMaker: z.boolean()
};
const taskFields = {
  title: name, kind: z.enum(["Follow-up", "Meeting", "Proposal", "Clarification", "Feedback"]),
  dueDate: date, notes: z.string().trim().max(4000)
};
const limits = {
  submissionHours: z.number().int().min(1).max(720), feedbackHours: z.number().int().min(1).max(720),
  dormantDays: z.number().int().min(1).max(365), renewalDays: z.number().int().min(1).max(365)
};
const commands = z.discriminatedUnion("action", [
  z.strictObject({ ...details, action: z.literal("createAccount"), name }).partial({
    ownerId:true,industry:true,website:true,location:true,nextAction:true,expectedClose:true,stage:true,lostReason:true
  }),
  z.strictObject({ ...details, action: z.literal("updateAccount"), accountId }).partial({
    ownerId:true,industry:true,website:true,location:true,nextAction:true,expectedClose:true,stage:true,lostReason:true
  }),
  z.strictObject({ action: z.literal("contact"), accountId, contactId: name.optional(), ...contactFields }),
  z.strictObject({ action: z.literal("note"), accountId, text: note }),
  z.strictObject({ action: z.literal("task"), accountId, ...taskFields, notes: taskFields.notes.default("") }),
  z.strictObject({ action: z.literal("completeTask"), accountId, taskId: name }),
  z.strictObject({
    action: z.literal("draft"), accountId, title: name.max(140), jdText: z.string().trim().min(1).max(30000),
    jobType: z.enum(["C2C","C2H","FTE"]), openings: z.number().int().min(1).max(10000),
    workMode: z.enum(["REMOTE","HYBRID","ONSITE"]), location: short,
    requiredSkills: z.array(name.max(80)).max(30),
    minExperience: z.number().min(0).max(80).optional(), maxExperience: z.number().min(0).max(80).optional(),
    workingHours: z.string().trim().max(120).optional()
  }),
  z.strictObject({
    action: z.literal("feedback"), accountId, jobId: name, text: note,
    outcome: z.enum(["Pending", "Interview", "Selected", "Rejected", "On hold", "Other"])
  }),
  z.strictObject({ action: z.literal("settings"), ...limits })
]);
type Command = z.infer<typeof commands>;
type Row = Record<string, unknown>;
type AppState = { clients?: Row[]; users?: Row[]; placements?: Row[]; interviews?: Row[] };
const contactSchema = z.object(contactFields);
type Contact = z.infer<typeof contactSchema>;
interface Account {
  id: string; name: string; clientId: string | null; ownerId: string; stage: typeof stages[number];
  industry: string; website: string; location: string; nextAction: string; expectedClose: string; lostReason: string;
  createdAt: string; updatedAt: string; onboardedAt: string | null; contacts: (Contact & { id: string })[];
}
interface Activity {
  id: string; accountId: string; actorId: string; actorName: string; kind: string;
  text: string; createdAt: string; jobId?: string; outcome?: string;
  ownerId?: string; previousOwnerId?: string; fromStage?: string; toStage?: string; lostReason?: string;
}
type Task = Extract<Command, { action: "task" }>;
interface State {
  accounts: Account[];
  tasks: (Omit<Task,"action"> & { id: string; createdAt: string; completedAt: string | null; completedOwnerId?: string })[];
  events: Activity[];
  settings: { submissionHours: number; feedbackHours: number; dormantDays: number; renewalDays: number };
}
function domain(value: string) {
  try {
    if (/\s/.test(value) || (/^[a-z]+:/i.test(value) && !/^https?:\/\//i.test(value))) return "";
    const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
    if (url.username || url.password || !url.hostname.includes(".")) return "";
    return url.hostname.toLowerCase().replace(/^www\./,"").replace(/\.$/,"");
  } catch { return ""; }
}
const companyKey = (value: string) => clientKey(value).replace(/[\p{P}\s]+/gu, "");
const active = (row: Row) => String(row.status ?? "").toLowerCase() === "active";
const executive = (role: string) => ["CEO","Managing Director"].includes(role);
function forbidden(): never { throw new AppError("You do not have access to this action.", 403); }
function unavailable(): never { throw new AppError("Record unavailable. Refresh the workspace.", 404); }
function duplicate(): never { throw new AppError("This company is already listed. Ask your manager to check ownership.", 409); }

function directory(app: AppState, actor: AuthUser) {
  const all = executive(actor.role);
  const manager = actor.role === "BD Manager";
  const people = (app.users || []).map((row): Row => row.role === "MD" ? { ...row, role: "Managing Director" } : row);
  const self = people.find(row => row.id === actor.id);
  if (actor.id !== "usr-admin" && (!self || !active(self) || self.role !== actor.role ||
    String(self.email).trim().toLowerCase() !== actor.email.toLowerCase())) forbidden();
  const users = people.filter(row => {
    const role = String(row.role);
    if (!row.id || !active(row)) return false;
    if (all) return isBDRole(role) || executive(role);
    return row.id === actor.id || (manager && role === "BD Executive" && row.managerId === actor.id);
  }).map(row => ({ id: String(row.id), name: String(row.name), role: String(row.role) }));
  if (actor.id === "usr-admin" && !users.some(u => u.id === actor.id)) {
    users.push({ id: actor.id, name: actor.name, role: actor.role });
  }
  const permitted = new Set(users.map(u => u.id));
  return { users, canAssign: all || manager, canConfigure: all, permitted,
    visible: (a: Account) => all || permitted.has(a.ownerId) };
}

function blankAccount(id: string, name: string, now: string): Account {
  return { id, name, clientId: null, ownerId: "", stage: stages[0], website: "", location: "", industry: "",
    nextAction: "", expectedClose: "", lostReason: "", createdAt: now, updatedAt: now, onboardedAt: null, contacts: [] };
}

// Existing clients are projected on read. Only a deliberate BD action saves a
// BD record. Never infer a BD assignment from the ATS contact or recruiter.
function withClients(state: State, clients: Row[]) {
  const rows = new Map(state.accounts.map(a => [a.id, a]));
  const linked = new Map(state.accounts.filter(a => a.clientId).map(a => [a.clientId, a]));
  for (const row of clients) {
    if (!row.id || !row.name) continue;
    const id = String(row.id);
    const label = String(row.name);
    const previous = linked.get(id);
    if (previous) {
      previous.name = label;
      continue;
    }
    const timestamp = Date.parse(String(row.createdAt ?? ""));
    const created = Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : "";
    const account = blankAccount("client:" + id, label, created);
    account.clientId = id;
    account.stage = "Client onboarded";
    account.onboardedAt = created || null;
    account.industry = String(row.industry || "");
    account.location = String(row.location || "");
    account.website = String(row.website || "");
    rows.set(account.id, account);
  }
  return rows;
}

async function checkCompany(tx: Prisma.TransactionClient, accounts: Map<string, Account>, account: Account, checkName: boolean) {
  const key = companyKey(account.name);
  if (!key) throw new AppError("Enter a company name.", 400);
  const site = domain(account.website);
  for (const other of accounts.values()) {
    if (other.id !== account.id && ((checkName && key === companyKey(other.name)) ||
        (site && site === domain(other.website)))) duplicate();
  }
  if (!checkName) return;
  if ((await clientLinks(tx)).some(rule => companyKey(rule.alias) === key)) duplicate();
  const clients = await tx.client.findMany({ select: { id: true, name: true } });
  if (clients.some(c => c.id !== account.clientId && companyKey(c.name) === key)) duplicate();
}

async function apply(tx: Prisma.TransactionClient, app: AppState, state: State, accounts: Map<string, Account>,
  actor: AuthUser, access: ReturnType<typeof directory>, cmd: Command) {
  const now = new Date().toISOString();
  const log = (accountId: string, kind: string, text: string, jobId?: string, outcome?: string,
    transition?: Pick<Activity, "previousOwnerId" | "fromStage" | "toStage" | "lostReason">) =>
    state.events.push({ id: randomUUID(), accountId, actorId: actor.id, actorName: actor.name, kind, text,
      createdAt: now, jobId, outcome, ownerId: accounts.get(accountId)?.ownerId ?? "", ...transition });
  if (cmd.action === "settings") {
    if (!access.canConfigure) forbidden();
    state.settings = z.object(limits).parse(cmd);
    log("", "Settings", "Updated follow-up thresholds");
    return;
  }
  const account = cmd.action === "createAccount" ? blankAccount(randomUUID(),cmd.name,now) : accounts.get(cmd.accountId);
  if (!account || (cmd.action !== "createAccount" && !access.visible(account))) unavailable();
  if (!state.accounts.includes(account)) state.accounts.push(account);
  accounts.set(account.id, account);
  account.updatedAt = now;
  switch (cmd.action) {
    case "createAccount":
    case "updateAccount": {
      const create = cmd.action === "createAccount";
      const before = { ...account };
      const owner = create ? (cmd.ownerId || actor.id) : cmd.ownerId ?? account.ownerId;
      if (owner !== account.ownerId && ((!access.canAssign && owner !== actor.id) ||
        (owner ? !access.permitted.has(owner) : !access.canConfigure))) forbidden();
      for (const key of ["industry","location","website","nextAction","expectedClose","lostReason"] as const) {
        if (cmd[key] !== undefined) account[key] = cmd[key];
      }
      account.ownerId = owner;
      account.stage = cmd.stage ?? account.stage;
      if (account.stage === "Lost" && !account.lostReason) throw new AppError("Enter the loss reason.", 400);
      if (account.stage !== "Lost") account.lostReason = "";
      const promote = !account.clientId && ["Client onboarded","Business generated"].includes(account.stage);
      if (create || promote || before.website !== account.website) await checkCompany(tx,accounts,account,create || promote);
      if (promote) {
        const clientId = "bd-client-" + account.id;
        const client = { id: clientId, name: account.name, location: account.location, industry: account.industry,
          createdAt: now, owner: "" };
        await tx.client.create({ data: { id: clientId, name: client.name, location: client.location } });
        app.clients = [...(app.clients ?? []),client];
        await tx.runtimeState.update({ where: { key: "app-state" }, data: { value: app as Prisma.InputJsonValue } });
        account.clientId = clientId;
        account.onboardedAt = now;
      }
      if (create || before.stage !== account.stage || before.lostReason !== account.lostReason) {
        log(account.id, create ? "Account created" : "Stage", (create ? "" : before.stage + " → ") +
          account.stage + (account.lostReason ? " · " + account.lostReason : ""), undefined, undefined,
          { fromStage: create ? undefined : before.stage, toStage: account.stage, lostReason: account.lostReason || undefined });
      }
      if (before.ownerId !== owner) {
        const label = (id: string) => access.users.find(u => u.id === id)?.name || (id ? "Previous owner" : "Unassigned");
        log(account.id, "Owner", label(before.ownerId) + " → " + label(owner),
          undefined, undefined, { previousOwnerId: before.ownerId });
      }
      if (!create) {
        const fields = (["industry","location","website","nextAction","expectedClose"] as const)
          .filter(k => before[k] !== account[k]).map(k => k.replace("nextAction","next action").replace("expectedClose","expected close"));
        if (fields.length) log(account.id, "Account updated", "Updated " + fields.join(", "));
      }
      break;
    }
    case "contact": {
      const previous = account.contacts.find(c => c.id === cmd.contactId);
      if (cmd.contactId && !previous) unavailable();
      const fields = contactSchema.parse(cmd);
      if (account.contacts.some(c => c !== previous && ((cmd.email && c.email.toLowerCase() === cmd.email.toLowerCase()) ||
        (cmd.phone && c.phone && c.phone.replace(/\D/g,"") === cmd.phone.replace(/\D/g,""))))) {
        throw new AppError("This contact is already listed for this company.", 409);
      }
      if (previous) Object.assign(previous, fields);
      else account.contacts.push({ id: randomUUID(), ...fields });
      log(account.id, "Contact", (previous ? "Updated " : "Added ") + cmd.name);
      break;
    }
    case "note":
      log(account.id, "Note", cmd.text);
      break;
    case "task": {
      state.tasks.push({ ...z.object(taskFields).parse(cmd), accountId: account.id, id: randomUUID(), createdAt: now, completedAt: null });
      log(account.id, cmd.kind, cmd.title + " · Due " + cmd.dueDate);
      break;
    }
    case "completeTask": {
      const task = state.tasks.find(t => t.accountId === account.id && t.id === cmd.taskId);
      if (!task) unavailable();
      if (!task.completedAt) {
        task.completedAt = now;
        task.completedOwnerId = account.ownerId;
        log(account.id, "Completed", task.title);
      }
      break;
    }
    case "draft": {
      if (!account.clientId) throw new AppError("Onboard this client before creating a requirement.", 409);
      const existing = await tx.job.findMany({ where: { clientId: account.clientId,
        status: { in: ["DRAFT","ACTIVE","PAUSED","ON_HOLD"] } }, select: { title: true } });
      if (existing.some(j => clientKey(j.title) === clientKey(cmd.title))) {
        throw new AppError("This client already has an open or pending requirement with that title.",409);
      }
      const incoming = await unlinkedBDRequirements(tx, new Map([[account.clientId,account.id]]));
      if (incoming.some(row => clientKey(row.title) === clientKey(cmd.title))) {
        throw new AppError("This role is already in the requirements sheet. Resolve its missing details first.",409);
      }
      await tx.client.upsert({ where: { id: account.clientId }, update: {}, create: { id: account.clientId, name: account.name } });
      const job = await jobService.createBusinessRequirementDraft(tx, {
        title: cmd.title, jdText: cmd.jdText, jobType: cmd.jobType, openings: cmd.openings, clientId: account.clientId,
        workMode: cmd.workMode, location: cmd.location, primaryTimeZone: "Asia/Kolkata", requiredSkills: cmd.requiredSkills,
        minExperience: cmd.minExperience, maxExperience: cmd.maxExperience, workingHours: cmd.workingHours
      }, actor);
      log(account.id, "Requirement", job.title + " · Sent for management approval",job.id);
      break;
    }
    case "feedback": {
      if (!account.clientId || !await tx.job.findFirst({
        where: { id: cmd.jobId, clientId: account.clientId }, select: { id: true }
      })) unavailable();
      log(account.id, "Feedback",cmd.text,cmd.jobId,cmd.outcome);
      break;
    }
  }
}

async function workspace(tx: Prisma.TransactionClient, actor: AuthUser) {
  if (!executive(actor.role) && !isBDRole(actor.role)) forbidden();
  const appRecord = await tx.runtimeState.findUnique({ where: { key: "app-state" } });
  if (!appRecord?.value) throw new AppError("ATS client directory unavailable.",503);
  const app = appRecord.value as AppState;
  const access = directory(app,actor);
  const saved = await tx.runtimeState.findUnique({ where: { key: stateKey } });
  const state = (saved?.value ?? {
    accounts: [], tasks: [], events: [], settings: { submissionHours: 24, feedbackHours: 48, dormantDays: 30, renewalDays: 30 }
  }) as unknown as State;
  return { app, access, state, accounts: withClients(state, app.clients ?? []) };
}

// Scope before looking up any requirement. This transaction ends before a model is called.
export async function readBDAccount<T>(actor: AuthUser, id: string, read: (
  tx: Prisma.TransactionClient, account: Pick<Account, "id" | "clientId" | "stage">,
  history: () => Promise<Awaited<ReturnType<typeof bdDelivery>>["requirements"]>
) => Promise<T>) {
  return prisma.$transaction(async tx => {
    const {app, access, state, accounts} = await workspace(tx, actor);
    const account = accounts.get(id);
    if (!account || !access.visible(account)) unavailable();
    const { clientId, stage } = account;
    const scope = { id, clientId, stage };
    return read(tx, scope, async () => (await bdDelivery(
      tx, [scope], app, state.events.filter(e => e.accountId === id)
    )).requirements);
  }, { timeout: 15000 });
}

export async function businessDevelopment(actor: AuthUser, body?: unknown) {
  if (!executive(actor.role) && !isBDRole(actor.role)) forbidden();
  const action = body && typeof body === "object" ? (body as Row).action : undefined;
  const saveTargets = action === "setTargets";
  const saveAgreement = typeof action === "string" && action.startsWith("agreement");
  // Each domain validates its own strict command after the live access check.
  const parsed = body === undefined || saveTargets || saveAgreement ? null : commands.safeParse(body);
  if (parsed && !parsed.success) {
    const field = parsed.error.issues[0]?.path.join(" ");
    throw new AppError(field ? "Check the value for " + field + "." : "Check the fields and try again.",400);
  }
  return prisma.$transaction(async tx => {
    const { app, access, state, accounts } = await workspace(tx, actor);
    if (parsed) {
      await apply(tx,app,state,accounts,actor,access,parsed.data);
      const value = JSON.parse(JSON.stringify(state)) as Prisma.InputJsonValue;
      await tx.runtimeState.upsert({ where: { key: stateKey }, create: { key: stateKey, value }, update: { value } });
    }
    const visible = [...accounts.values()].filter(access.visible);
    const ids = new Set(visible.map(a => a.id));
    const events = state.events.filter(e => ids.has(e.accountId));
    const delivery = await bdDelivery(tx,visible,app,events);
    const ownership = new Map<string, Activity[]>();
    for (const event of events) {
      if (event.kind !== "Owner") continue;
      const history = ownership.get(event.accountId) || [];
      history.push(event);
      ownership.set(event.accountId,history);
    }
    const snapshot = {
      accounts: visible, users: access.users, stages, settings: state.settings,
      canAssign: access.canAssign, canConfigure: access.canConfigure, events,
      tasks: state.tasks.filter(task => ids.has(task.accountId)),
      ...delivery,
      requirements: delivery.requirements.map(job => ({
        ...job,
        ownerId: ownerAt(accounts.get(job.accountId)!, ownership.get(job.accountId) || [], job.createdAt)
      }))
    };
    const performance = await bdPerformance(tx, actor, snapshot, saveTargets ? body : undefined);
    const agreements = await bdAgreements(tx, actor, snapshot, saveAgreement ? body : undefined);
    return { ...snapshot, ...performance, ...agreements };
  }, { timeout: 15000 });
}
