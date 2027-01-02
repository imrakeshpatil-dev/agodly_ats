import type { Job, Prisma, RequirementSheetSource } from "@prisma/client";
import { AppError } from "../../middleware/error.middleware";
import type { AuthUser } from "../auth.service";
import { columns, sheetsEnabled } from "./sheet-reader";

export const revised = "Review sheet changes";
export const changes = (base: string[], row: string[]) => columns.flatMap((field,i) =>
  base[i] !== row[i] ? [{ field, before: base[i], after: row[i] }] : []);

export const formulaError = (value: string) => /^#(?:REF!|VALUE!|N\/A|DIV\/0!|NAME\?|NUM!|ERROR!|NULL!|LOADING!)/i.test(value);

export function freshSheetPoll(poll: Prisma.JsonValue | undefined) {
  const status = poll as { checkedAt?: string; failed?: boolean } | undefined;
  const age = Date.now() - Date.parse(status?.checkedAt || "");
  return sheetsEnabled() && status?.failed === false && age >= 0 && age < 10 * 60_000;
}

type ReviewSource = RequirementSheetSource & {
  job: Pick<Job, "status" | "visibilityScope" | "approvedAt" | "approvedByUserId" | "jdText" | "description"> | null;
};

// Derive both the preview and the permitted write from the saved revisions. Request
// bodies carry version tokens only. Never trust a JD, status or diff from the browser.
export function reviewDetails(source: ReviewSource, poll: Prisma.JsonValue | undefined) {
  const { job } = source;
  const row = source.latest as string[];
  const diffs = job && source.issue === revised ? changes(source.original as string[], row) : [];
  const hasJdChange = diffs.some(c => c.field === columns[16]);
  const canApplyJd = hasJdChange && diffs.length === 1 && !!job && job.status === "DRAFT" &&
    job.visibilityScope === "RECRUITMENT_TEAM" && !job.approvedAt && !job.approvedByUserId &&
    source.imported && !!source.rowNumber && row[0] === source.reqId && ["open", "active"].includes(row[10]?.trim().toLowerCase()) &&
    !!row[16]?.trim() && row[16].length <= 20000 && !row.some(formulaError) &&
    freshSheetPoll(poll);
  return { changes: diffs, canApplyJd, atsJd: hasJdChange ? job?.jdText || job?.description || "" : undefined };
}

// This must run in the same transaction as the corresponding job write.
// The old draft status keeps pre-publication details out of recruiter history.
export async function recordSheetReview(
  tx: Prisma.TransactionClient, source: RequirementSheetSource, job: Job, user: AuthUser, applyJd: boolean
) {
  const latest = source.latest as string[];
  const audit: Prisma.JsonObject = { reqId:source.reqId, fields:changes(source.original as string[],latest).map(c => c.field) };
  if (applyJd) audit.jdText = { from:job.jdText || job.description || "", to:latest[16] };
  const result = await tx.requirementSheetSource.updateMany({
    where: { reqId: source.reqId, jobId:job.id, issue:revised, updatedAt:source.updatedAt },
    data: { original:latest, issue:"" }
  });
  if (result.count !== 1) throw new AppError("The sheet changed. Refresh and review again.",409);
  await tx.jobAudit.create({ data: { jobId:job.id, jobTitle:job.title, actorId:user.id, actorName:user.name,
    action:applyJd ? "SHEET_JD_APPLIED" : "SHEET_CHANGE_REVIEWED", fromStatus:job.status, toStatus:job.status, changes:audit } });
}
