import { sheetClientResolver } from "./sheet-client-links";
import type { Job, Prisma, RequirementSheetSource } from "@prisma/client";
import { AppError } from "../../middleware/error.middleware";
import { jobService, sheetStatusKey as statusKey } from "../job.service";
import { normalizeJobInput } from "../job-domain";
import { prisma } from "../prisma.service";
import { columns, loadSheet, sheetsEnabled, tabLink } from "./sheet-reader";
import type { AuthUser } from "../auth.service";

const normalize = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const isOpen = (row: string[]) => ["open", "active"].includes(normalize(row[10]));
const known = ["open","active","on hold","hold","paused","closed","filled","cancelled","canceled","archived","draft"];
const revised = "Review sheet changes";
const removed = "Missing from sheet";
const duplicate = "Duplicate Req ID";
const deleted = "ATS job removed";
const inactive = "Inactive in sheet";
const changes = (base: string[], row: string[]) => columns.flatMap((field,i) =>
  base[i] !== row[i] ? [{ field, before: base[i], after: row[i] }] : []);

const formulaError = (value: string) => /^#(?:REF!|VALUE!|N\/A|DIV\/0!|NAME\?|NUM!|ERROR!|NULL!|LOADING!)/i.test(value);

type ReviewSource = RequirementSheetSource & {
  job: Pick<Job, "status" | "visibilityScope" | "approvedAt" | "approvedByUserId" | "jdText" | "description"> | null;
};

// Derive both the preview and the permitted write from the saved revisions. Request
// bodies carry version tokens only. Never trust a JD, status or diff from the browser.
function reviewDetails(source: ReviewSource, poll: Prisma.JsonValue | undefined) {
  const { job } = source;
  const row = source.latest as string[];
  const diffs = job && source.issue === revised ? changes(source.original as string[], row) : [];
  const hasJdChange = diffs.some(c => c.field === columns[16]);
  const status = poll as { checkedAt?: string; failed?: boolean } | undefined;
  const age = Date.now() - Date.parse(status?.checkedAt || "");
  const canApplyJd = hasJdChange && diffs.length === 1 && !!job && job.status === "DRAFT" &&
    job.visibilityScope === "RECRUITMENT_TEAM" && !job.approvedAt && !job.approvedByUserId &&
    source.imported && !!source.rowNumber && row[0] === source.reqId && isOpen(row) &&
    !!row[16]?.trim() && row[16].length <= 20000 && !row.some(formulaError) &&
    sheetsEnabled() && status?.failed === false && age >= 0 && age < 10 * 60_000;
  return { changes: diffs, canApplyJd, atsJd: hasJdChange ? job?.jdText || job?.description || "" : undefined };
}

function toDate(raw: string) {
  if (!raw) return null;
  const match = raw.match(/^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/);
  const iso = match ? [match[3], String("jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(match[2].toLowerCase()) + 1).padStart(2,"0"),match[1].padStart(2,"0")].join("-") : raw;
  if (!/^\d{4}-\d\d-\d\d$/.test(iso) || !Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0,10) !== iso) throw Error();
  return iso;
}

export function sheetDraft(row: string[], clientId: string | null) {
  const [,client,title,family,hiring,priority,,,target,seats,,experience,shift,location,amount,rate,notes] = row;
  const jobType = hiring.toUpperCase();
  const workMode = /\bremote\b/i.test(location) ? "REMOTE" : /hybrid/i.test(location) ? "HYBRID" : "ONSITE";
  const city = location.replace(/\b(remote|hybrid|on[ -]?site)\b/ig,"").replace(/^[- ,/:]+|[- ,/:]+$/g,"").trim();
  if (!client || !title || title.length > 140 || !["C2C","C2H","FTE"].includes(jobType) ||
      !/^\d+$/.test(seats) || !location || notes.length > 20000 ||
      (experience && !/^\d+(\.\d+)?\+?$/.test(experience)) ||
      row.some(formulaError)) throw Error();
  const unit = normalize(rate).replace(/\s/g,"");
  const billingRateType = unit === "inr/hour" ? "Hourly" : unit === "inr/month" ? "Monthly" : null;
  const number = amount.replace(/^₹\s*/,"");
  if (amount && (!/^(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d{1,2})?$/.test(number) ||
    jobType === "FTE" || !billingRateType)) throw Error();
  return normalizeJobInput({
    title, clientId, description: notes, jdText: notes, requiredSkills: family ? [family] : [],
    priority, jobType, openings: Number(seats), minExperience: experience.replace(/\+$/, ""),
    workingHours: shift, primaryTimeZone: "Asia/Kolkata", workMode, locations: city ? [city] : [],
    currency: "INR", billingRateType, maxBillingRate: amount ? Number(number.replace(/,/g,"")) : null,
    targetClosureAt: toDate(target), status: "DRAFT", visibilityScope: "RECRUITMENT_TEAM"
  });
}

export function parseSheet(rows: string[][]) {
  const byId = new Map<string, { row: string[]; number: number; repeated: boolean }>();
  const invalid: number[] = [];
  rows.forEach((values,i) => {
    const row = columns.map((_,j) => (values[j] || "").trim());
    if (!row.some(Boolean)) return;
    const id = row[0].normalize("NFKC").toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._/-]{0,79}$/.test(id)) { invalid.push(i+7); return; }
    row[0] = id;
    const existing = byId.get(id);
    if (existing) existing.repeated = true;
    else byId.set(id, { row, number: i+7, repeated: false });
  });
  return { byId, invalid };
}

// All source bookkeeping and generated jobs commit together. A failed fetch never implies deletion.
export async function reconcileSheet(rows: string[][], started = Date.now()) {
  const { byId, invalid } = parseSheet(rows);
  return prisma.$transaction(async tx => {
    const lock = await tx.runtimeState.upsert({ where: { key: statusKey }, create: { key: statusKey, value: {} }, update: { updatedAt: new Date() } });
    const previous = lock.value as { started?: number };
    if (previous.started && previous.started > started) throw Error("Superseded import");
    const existing = await tx.requirementSheetSource.findMany();
    const linked = new Map(existing.map(item => [item.reqId, item]));
    const resolveClient = await sheetClientResolver(tx);
    const identity = (row: string[]) => {
      const id = resolveClient(row[1]);
      return JSON.stringify([id, id ? null : normalize(row[1]), normalize(row[2])]);
    };
    const jobs = await tx.job.findMany({ select: { title: true, clientId: true, referenceNo: true } });
    const seen = new Set(existing.filter(s => s.jobId).map(s => identity(s.original as string[])));
    const summary = { started, checkedAt: new Date().toISOString(), invalid, open: 0, inactive: 0, created: 0, review: invalid.length, linked: 0, failed: false };
    for (const [reqId, item] of byId) {
      const { row, number: rowNumber, repeated } = item;
      const old = linked.get(reqId);
      const open = isOpen(row);
      if (open) summary.open++; else summary.inactive++;
      let jobId = old?.jobId || null;
      let original = old?.original as string[] || row;
      let issue = "";
      if (repeated) issue = duplicate;
      else if (!known.includes(normalize(row[10]))) issue = "Check status";
      else if (jobId) {
        if (changes(original,row).length) issue = revised;
      } else if (old?.imported) {
        issue = deleted;
      } else if (!open) issue = inactive;
      else {
        const clientId = resolveClient(row[1]);
        const possible = jobs.some(j => normalize(j.referenceNo || "") === normalize(reqId) ||
          (normalize(j.title) === normalize(row[2]) && (!clientId || !j.clientId || j.clientId === clientId)));
        if (possible || seen.has(identity(row))) issue = "Possible existing job";
        else {
          let draft;
          try { draft = sheetDraft(row, clientId); } catch { issue = "Check role, client, dates, seats or rate"; }
          if (draft) {
            const job = await jobService.createSheetDraft(tx, { ...draft }, reqId);
            jobId = job.id;
            original = row;
            seen.add(identity(row));
            summary.created++;
          }
        }
      }
      if (jobId) summary.linked++;
      if (issue && issue !== inactive) summary.review++;
      if (old && old.issue === issue && old.rowNumber === rowNumber && old.jobId === jobId && !changes(old.latest as string[],row).length) continue;
      const data = { rowNumber, jobId, imported: !!jobId || !!old?.imported, original, latest: row, issue };
      await tx.requirementSheetSource.upsert({ where: { reqId }, create: { reqId, ...data }, update: data });
    }
    for (const source of existing) {
      if (byId.has(source.reqId)) continue;
      if (source.jobId) summary.linked++;
      summary.review++;
      const issue = source.imported ? removed : "Row unavailable";
      if (source.rowNumber !== null || source.issue !== issue) {
        await tx.requirementSheetSource.update({ where: { reqId: source.reqId }, data: { rowNumber: null, issue } });
      }
    }
    await tx.runtimeState.update({ where: { key: statusKey }, data: { value: summary } });
    return summary;
  }, { timeout: 30000 });
}

let active: Promise<unknown> | undefined;
export async function syncSheet() {
  if (!sheetsEnabled()) throw new AppError("Google Sheets intake disabled",409);
  if (active) return active;
  const started = Date.now();
  active = loadSheet().then(rows => reconcileSheet(rows,started)).catch(async () => {
    const old = await prisma.runtimeState.findUnique({ where: { key: statusKey } });
    // A slow request must not invalidate a newer successful poll in another process.
    if (Number((old?.value as Prisma.JsonObject | undefined)?.started) > started) {
      throw new AppError("A newer sync completed. Refresh the report.", 409);
    }
    const value = { ...(old?.value as Prisma.JsonObject || {}), failed: true, failedAt: new Date().toISOString() };
    if (old) await prisma.runtimeState.updateMany({ where: { key: statusKey, updatedAt: old.updatedAt }, data: { value } });
    else await prisma.runtimeState.create({ data: { key: statusKey, value } });
    throw new AppError("Sync failed. Check Google access and the Requirements header row. Existing jobs are unchanged.",503);
  }).finally(() => { active = undefined; });
  return active;
}

export async function sheetReport() {
  const status = await prisma.runtimeState.findUnique({ where: { key: statusKey } });
  const sources = await prisma.requirementSheetSource.findMany({ orderBy: { reqId: "asc" }, include: {
    job: { select: { status: true, clientId: true, client: { select: { name: true } }, updatedAt: true,
      visibilityScope: true, approvedAt: true, approvedByUserId: true, jdText: true, description: true } }
  } });
  // Reviews can be acknowledged between polls. Count the outstanding issues
  // from the same rows returned to management, plus rows without a valid ID.
  const last = status?.value as Prisma.JsonObject | undefined;
  const review = sources.filter(s => s.issue && s.issue !== inactive).length +
    (Array.isArray(last?.invalid) ? last.invalid.length : 0);
  return { summary: last ? { ...last, review } : null, url: tabLink(), items: sources.map(s => {
    const row = s.latest as string[];
    return { id:s.reqId, client:row[1], title:row[2], status:row[10], issue:s.issue, row:s.rowNumber,
      jobId:s.jobId, jobStatus:s.job?.status, atsClient:s.job?.client?.name, needsClient:!!s.job && !s.job.clientId, hasNotes:!!row[16],
      revision:s.updatedAt.toISOString(), jobRevision:s.job?.updatedAt.toISOString(),
      ...reviewDetails(s, last) };
  }) };
}

// Review keeps the ATS wording. Only a separate, explicit apply-jd request can
// update a draft. Neither action can approve, publish or change other job fields.
export async function acknowledgeSheet(user: AuthUser, input: Record<string, unknown>) {
  const applyJd = input.action === "apply-jd";
  if (!applyJd && input.action !== "review") throw new AppError("Choose a valid review action.", 400);
  await prisma.$transaction(async tx => {
    const source = await tx.requirementSheetSource.findUnique({ where: { reqId: String(input.id) }, include: { job: true } });
    if (!source?.job || source.issue !== revised || source.updatedAt.toISOString() !== input.revision ||
        source.job.updatedAt.toISOString() !== input.jobRevision) throw new AppError("Refresh and review the latest revision.",409);
    const job = source.job;
    const latest = source.latest as string[];
    const audit: Prisma.JsonObject = { reqId:source.reqId, fields:changes(source.original as string[],latest).map(c => c.field) };
    if (applyJd) {
      const poll = await tx.runtimeState.findUnique({ where: { key: statusKey } });
      if (!reviewDetails(source, poll?.value).canApplyJd) {
        throw new AppError("Sync and review this requirement again. Only a valid JD-only change on an open draft can be applied.",409);
      }
      const jdText = latest[16];
      const result = await tx.job.updateMany({
        where: { id:job.id, updatedAt:job.updatedAt, status:"DRAFT", approvedAt:null, approvedByUserId:null, visibilityScope:"RECRUITMENT_TEAM" },
        data: { jdText, description:jdText, updatedByUserId:user.id }
      });
      if (result.count !== 1) throw new AppError("The draft changed. Refresh and review again.",409);
      audit.jdText = { from:job.jdText || job.description || "", to:jdText };
    }
    const result = await tx.requirementSheetSource.updateMany({
      where: { reqId: source.reqId, jobId:job.id, issue:revised, updatedAt:source.updatedAt },
      data: { original:latest, issue:"" }
    });
    if (result.count !== 1) throw new AppError("The sheet changed. Refresh and review again.",409);
    await tx.jobAudit.create({ data: { jobId:job.id, jobTitle:job.title, actorId:user.id, actorName:user.name,
      action:applyJd ? "SHEET_JD_APPLIED" : "SHEET_CHANGE_REVIEWED", fromStatus:job.status, toStatus:job.status, changes:audit } });
  });
}
