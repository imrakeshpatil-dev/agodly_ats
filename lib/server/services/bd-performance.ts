import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { AppError } from "../middleware/error.middleware";
import { ownerAt } from "./bd-owner";

const stateKey = "bd-targets:v1";
const goal = z.number().int().min(1).max(1000000).nullable();
const targetsCommand = z.strictObject({
  action: z.literal("setTargets"),
  ownerId: z.string().min(1).max(160),
  period: z.enum(["month", "quarter", "year"]),
  start: z.iso.date().refine(d => /^2\d{3}-\d\d-01$/.test(d)),
  revision: z.number().int().nonnegative(),
  goals: z.strictObject({
    prospects: goal, meetings: goal, clients: goal,
    requirements: goal, closures: goal, reactivations: goal
  })
}).refine(({ start, period }) => {
  const month = Number(start.slice(5, 7));
  return period === "month" || (period === "year" ? month === 4 : [1,4,7,10].includes(month));
});

type Target = Omit<z.infer<typeof targetsCommand>, "action"> & { updatedAt: string };
type TargetState = { targets: Target[]; history: (Target & { updatedBy: string })[] };
type Member = { id: string; name: string; role: string };
type Event = {
  accountId: string; kind: string; ownerId?: string; createdAt: string;
  fromStage?: string; toStage?: string; text: string;
};
type Snapshot = {
  canAssign: boolean; canConfigure: boolean; users: Member[];
  accounts: { id: string; clientId: string | null; ownerId: string; createdAt: string; onboardedAt: string | null }[];
  events: Event[];
  tasks: { accountId: string; title: string; kind: string; completedAt: string | null; completedOwnerId?: string }[];
  requirements: {
    accountId: string; title: string; status: string; createdAt: string; openedAt: string | null;
    ownerId: string; joinDates: string[]; countsAsDemand?: boolean;
  }[];
};
type Achievement = {
  ownerId: string; accountId: string; day: string; metric: keyof Target["goals"]; label: string;
};
const ist = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });

// Only the already scoped BD snapshot is used. No candidate records, personal
// identifiers or recruiter assignments are needed to attribute business.
function achievements(snapshot: Snapshot, visible: Set<string>) {
  const rows: Achievement[] = [];
  const today = ist.format(new Date());
  const accounts = new Map(snapshot.accounts.map(a => [a.id, a]));
  const timeline = new Map<string, Event[]>(snapshot.accounts.map(a => [a.id, []]));
  for (const e of snapshot.events) timeline.get(e.accountId)?.push(e);
  function add(metric: Achievement["metric"], accountId: string, at: string, ownerId: string, label: string) {
    if (!visible.has(ownerId) || !accounts.has(accountId) || !Number.isFinite(Date.parse(at))) return;
    const day = ist.format(new Date(at));
    if (day <= today) rows.push({ metric, ownerId, accountId, day, label });
  }
  for (const account of snapshot.accounts) {
    const events = timeline.get(account.id)!;
    const created = events.find(e => e.kind === "Account created");
    // Projected ATS clients predate BD tracking. Reassignment is not acquisition.
    if (created) {
      add("prospects", account.id, created.createdAt, created.ownerId ?? ownerAt(account, events, created.createdAt), "Account created");
      if (account.clientId && account.onboardedAt) {
        add("clients", account.id, account.onboardedAt, ownerAt(account, events, account.onboardedAt), "Client onboarded");
      }
    }
    for (const event of events) {
      if (event.kind !== "Stage" || !account.clientId || !account.onboardedAt || event.createdAt <= account.onboardedAt) continue;
      const [from, to] = event.text.split(" → ");
      if ((event.fromStage ?? from) === "Dormant" && ["Client onboarded","Business generated"].includes(event.toStage ?? to)) {
        add("reactivations", account.id, event.createdAt, event.ownerId ?? ownerAt(account, events, event.createdAt), "Client reactivated");
      }
    }
  }
  for (const task of snapshot.tasks) {
    const account = accounts.get(task.accountId);
    if (task.kind !== "Meeting" || !task.completedAt || !account) continue;
    add("meetings", account.id, task.completedAt,
      task.completedOwnerId ?? ownerAt(account, timeline.get(account.id)!, task.completedAt), task.title);
  }
  for (const job of snapshot.requirements) {
    if (job.countsAsDemand === false || ["UNLINKED", "DRAFT"].includes(job.status)) continue;
    const activated = job.openedAt || (job.status === "CANCELLED" ? "" : job.createdAt);
    if (activated) add("requirements", job.accountId, activated, job.ownerId, job.title);
    for (const date of job.joinDates) add("closures", job.accountId, date, job.ownerId, job.title);
  }
  return rows;
}

export async function bdPerformance(
  tx: Prisma.TransactionClient, actor: Member, snapshot: Snapshot, command?: unknown
) {
  const managers = ["CEO", "Managing Director"];
  const people = new Map(snapshot.users.map(user => [user.id, user]));
  const visible = new Set(people.keys());
  const saved = await tx.runtimeState.findUnique({ where: { key: stateKey } });
  const state = (saved?.value ?? { targets: [], history: [] }) as unknown as TargetState;
  if (command !== undefined) {
    const parsed = targetsCommand.safeParse(command);
    if (!parsed.success) throw new AppError("Check the reporting period and enter whole numbers from 1 to 1,000,000 or leave targets blank.", 400);
    const { action: _action, ...input } = parsed.data;
    const member = people.get(input.ownerId);
    const executive = snapshot.canConfigure && managers.includes(actor.role);
    const direct = snapshot.canAssign && actor.role === "BD Manager" && actor.id !== input.ownerId && member?.role === "BD Executive";
    if (!member || !(executive || direct)) throw new AppError("You cannot set targets for this member.", 403);
    const index = state.targets.findIndex(t => t.ownerId === input.ownerId && t.period === input.period && t.start === input.start);
    if ((state.targets[index]?.revision ?? 0) !== input.revision) {
      throw new AppError("These targets have changed. Refresh the report to review the latest values.", 409);
    }
    const target = { ...input, revision: input.revision + 1, updatedAt: new Date().toISOString() };
    if (index < 0) state.targets.push(target);
    else state.targets[index] = target;
    state.history.push({ ...target, updatedBy: actor.id });
    const value = state as Prisma.InputJsonValue;
    await tx.runtimeState.upsert({ where: { key: stateKey }, create: { key: stateKey, value }, update: { value } });
  }
  return {
    targets: state.targets.filter(row => visible.has(row.ownerId)),
    achievements: achievements(snapshot, visible)
  };
}
