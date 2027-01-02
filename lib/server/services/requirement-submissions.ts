import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";

import { AppError } from "../middleware/error.middleware";
import type { CandidateRecord } from "../types/candidate";
import { normalizeEmail, normalizePhone } from "../utils/text";
import type { AuthUser } from "./auth.service";
import { authorizationService } from "./authorization.service";
import { candidateStoreService } from "./candidate-store.service";
import { prisma } from "./prisma.service";

const scope = "RECRUITMENT_TEAM";
const conflict = () => new AppError("This candidate has already been submitted for this requirement.", 409);

function candidateKeys(candidate: CandidateRecord) {
  const email = normalizeEmail(candidate.email);
  const phone = normalizePhone(candidate.phone).replace(/^(?:91|0)([6-9]\d{9})$/, "$1");
  const key = (field: string, value: string) => createHash("sha256").update(field + ":" + value).digest("hex");
  return {
    emailKey: email ? key("email", email) : null,
    phoneKey: phone.length >= 10 ? key("phone", phone) : null
  };
}

// Follow historical merge aliases to preserve deduplication after a candidate merge.
function identityGraph(candidates: CandidateRecord[]) {
  const byId = new Map(candidates.map(candidate => [candidate.id, candidate]));
  const byPrimary = new Map<string, string[]>();
  for (const candidate of candidates) {
    if (!candidate.mergedInto) continue;
    const aliases = byPrimary.get(candidate.mergedInto) || [];
    aliases.push(candidate.id);
    byPrimary.set(candidate.mergedInto, aliases);
  }
  return (targetId: string) => {
    const ids = new Set<string>();
    const pending = [targetId];
    while (pending.length) {
      const id = pending.pop()!;
      if (ids.has(id)) continue;
      ids.add(id);
      const candidate = byId.get(id);
      if (candidate?.mergedInto) pending.push(candidate.mergedInto);
      pending.push(...(byPrimary.get(id) || []));
    }
    return ids;
  };
}

export async function recordRequirementSubmission(user: AuthUser, jobId: string, candidateId: string) {
  const context = await authorizationService.currentRequirementContext(user);
  if (!context.activeRecruitmentMember) throw new AppError("An active recruiter or TA manager is required", 403);
  try {
    return await prisma.$transaction(async tx => {
      // Claim the open job with a conditional no-op write before reading candidates.
      // This serialises the submission with management's close or pause action on SQLite.
      const open = await tx.job.updateMany({
        where: { id: jobId, visibilityScope: scope, status: "ACTIVE", approvedAt: { not: null }, archivedAt: null },
        data: { status: "ACTIVE" }
      });
      if (!open.count) {
        const job = await tx.job.findUnique({ where: { id: jobId }, select: { visibilityScope: true, approvedAt: true } });
        if (job?.visibilityScope !== scope || !job.approvedAt) throw new AppError("Requirement not found", 404);
        throw new AppError("This requirement is not accepting submissions", 409);
      }

      const directory = await tx.runtimeState.findUnique({ where: { key: "app-state" }, select: { value: true } });
      const users = (directory?.value as { users?: Record<string, unknown>[] })?.users;
      const currentContext = authorizationService.contextFromUsers(user, Array.isArray(users) ? users : []);
      if (!currentContext.activeRecruitmentMember) throw new AppError("An active recruiter or TA manager is required", 403);
      const { candidates } = await candidateStoreService.transactionPool(tx);
      const candidate = candidates.find(row => row.id === candidateId);
      if (!candidate || candidate.status !== "ACTIVE" || candidate.deletedAt || candidate.mergedInto ||
          !authorizationService.canEditCandidate(currentContext, candidate)) {
        throw new AppError("Candidate not found", 404);
      }
      const linkedIdentities = identityGraph(candidates);
      const identities = linkedIdentities(candidate.id);
      const keys = candidateKeys(candidate);
      // Also check current contact data for previously submitted records.
      // A correction or a merge must not create a second submission.
      const previous = await tx.requirementSubmission.findMany({
        where: { jobId }, select: { candidateId: true }
      });
      const previousIds = new Set(previous.flatMap(row => [...linkedIdentities(row.candidateId)]));
      const duplicate = Array.from(identities).some(id => previousIds.has(id)) || candidates.some(row => {
        if (!previousIds.has(row.id)) return false;
        const existing = candidateKeys(row);
        return (keys.emailKey && keys.emailKey === existing.emailKey) || (keys.phoneKey && keys.phoneKey === existing.phoneKey);
      });
      if (duplicate) throw conflict();
      return tx.requirementSubmission.create({
        data: {
          jobId, candidateId,
          candidateOwnerUserId: candidate.ownerUserId,
          candidateAssigneeUserId: candidate.assignedRecruiterId,
          submittedByUserId: user.id,
          submittedByName: user.name,
          ...keys
        },
        select: { id: true, jobId: true, candidateId: true, submittedAt: true }
      });
    }, { timeout: 15000 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw conflict();
    throw error;
  }
}

export async function listRequirementSubmissions(user: AuthUser) {
  const context = await authorizationService.currentRequirementContext(user);
  if (!context.activeRecruitmentMember && !context.activeRequirementManager) return [];
  const visibleCandidateScope = context.activeRequirementManager && !["CEO", "Managing Director"].includes(user.role)
    ? await candidateStoreService.getCandidatesForContext(context) : undefined;
  const rows = await prisma.requirementSubmission.findMany({
    where: visibleCandidateScope ? { OR: [
      { submittedByUserId: user.id },
      { submittedByUserId: { in: [...context.visibleUserIds] } },
      { candidateId: { in: visibleCandidateScope.map(candidate => candidate.id) } }
    ] } : context.activeRequirementManager ? {} : { submittedByUserId: user.id },
    select: { jobId: true, candidateId: true, submittedByUserId: true, submittedByName: true, submittedAt: true },
    orderBy: { submittedAt: "desc" }
  });
  if (!rows.length) return [];
  const candidates = visibleCandidateScope ?? await candidateStoreService.getCandidatesForContext(context);
  const visibleIds = new Set(candidates.map(candidate => candidate.id));
  // Attribution can survive reassignment without revealing a now-private candidate.
  return rows.map(row => ({ ...row, candidateId: visibleIds.has(row.candidateId) ? row.candidateId : null }));
}

export async function preventLegacySharedSubmission(
  candidateId: string, jobIds: string[], stageJobId?: string
) {
  const ids = [...new Set(jobIds.filter(Boolean))];
  if (!ids.length) return;
  const shared = await prisma.job.findMany({
    where: { id: { in: ids }, visibilityScope: scope }, select: { id: true, status: true, approvedAt: true }
  });
  if (shared.some(job => !job.approvedAt)) throw new AppError("This shared requirement is awaiting approval", 409);
  const stageJob = shared.find(job => job.id === stageJobId);
  if (stageJob && stageJob.status !== "ACTIVE") throw new AppError("This requirement is not accepting submissions", 409);
  if (!shared.length) return;
  const accepted = await prisma.requirementSubmission.findMany({
    where: { jobId: { in: shared.map(job => job.id) }, candidateId }, select: { jobId: true }
  });
  const acceptedIds = new Set(accepted.map(row => row.jobId));
  if (shared.some(job => !acceptedIds.has(job.id))) {
    throw new AppError("Record the submission from the shared requirements queue first.", 409);
  }
}
