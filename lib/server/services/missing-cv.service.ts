import { rm } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";

import { AppError } from "../middleware/error.middleware";
import type { CandidateRecord } from "../types/candidate";
import { resolveRuntimeDataPath } from "../utils/runtime-data";
import type { AuthUser } from "./auth.service";
import { buildDataPreservingResumePatch, candidateResumeService, type CandidateResumeVersion } from "./candidate-resume.service";
import { bindOriginal, stageOriginals, wakeBackup } from "./drive/cv-backup";
import { mirrorEnabled } from "./drive/personal-vault";
import { prisma } from "./prisma.service";

type DirectoryUser = { id?: string; email?: string; name?: string; role?: string; status?: string };
type Database = Prisma.TransactionClient;

const identity = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
const hasReference = (value: unknown) => {
  if (!value || typeof value !== "object") return false;
  const resume = value as Record<string, unknown>;
  return Boolean(identity(resume.resumeUrl) || identity(resume.storedFileName));
};

function isMissing(candidate: CandidateRecord) {
  if (candidate.status !== "ACTIVE" || candidate.deletedAt || candidate.mergedInto || identity(candidate.resumeUrl)) return false;
  const data = candidate.parsedData;
  return !hasReference(data?.originalResume) &&
    !(Array.isArray(data?.resumeVersions) && data.resumeVersions.some(hasReference));
}

function ownsWork(candidate: CandidateRecord, user: AuthUser, directory: DirectoryUser[]) {
  const recordedId = [candidate.assignedRecruiterId, candidate.ownerUserId, candidate.uploadedByUserId, candidate.parsedData?.uploadedByUserId]
    .map(identity).find(Boolean);
  if (recordedId) return [identity(user.id), identity(user.email)].includes(recordedId);

  const recruiter = identity(candidate.recruiter);
  if (!recruiter) return false;
  const matches = directory.filter(person => [identity(person.name), identity(person.email)].includes(recruiter));
  return matches.length === 1 && identity(matches[0].id) === identity(user.id);
}

async function readQueue(db: Database, user: AuthUser) {
  if (!mirrorEnabled()) throw new AppError("CV backup is unavailable", 404);
  const directoryRow = await db.runtimeState.findUnique({ where: { key: "app-state" } });
  const directory = (directoryRow?.value as { users?: DirectoryUser[] })?.users ?? [];
  const accounts = directory.filter(person => person.id === user.id);
  const account = accounts[0];
  const role = account?.role === "MD" ? "Managing Director" : account?.role;
  if (user.role === "Viewer" || user.id === "usr-admin" || accounts.length !== 1 || account.status !== "Active" ||
      role !== user.role || identity(account.email) !== identity(user.email)) {
    throw new AppError("An active ATS staff account is required", 403);
  }
  const row = await db.runtimeState.findUnique({ where: { key: "candidate-store" } });
  const pool = row?.value as unknown as { candidates?: CandidateRecord[] } | undefined;
  if (!Array.isArray(pool?.candidates)) throw new AppError("Candidate storage is unavailable", 503);
  return { candidates: pool.candidates, pool, directory };
}

export async function listMissingCVs(user: AuthUser) {
  const { candidates, directory } = await readQueue(prisma, user);
  return candidates.filter(candidate => isMissing(candidate) && ownsWork(candidate, user, directory))
    .map(({ id, name, currentRole, currentCompany, location }) => ({ id, name, currentRole, currentCompany, location }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)) || a.id.localeCompare(b.id));
}

function requireMissing(candidates: CandidateRecord[], directory: DirectoryUser[], user: AuthUser, id: string) {
  const candidate = candidates.find(item => item.id === id);
  if (!candidate || !ownsWork(candidate, user, directory)) throw new AppError("Candidate not found in your queue", 404);
  if (!isMissing(candidate)) throw new AppError("This profile no longer needs a CV. Refresh your list.", 409);
  return candidate;
}

export async function attachMissingCV(user: AuthUser, id: string, file: Express.Multer.File) {
  if (!file.buffer.length || file.buffer.length > 10 * 1024 * 1024) throw new AppError("Choose a CV up to 10 MB", 400);
  const extension = path.extname(file.originalname).toLowerCase();
  const magic = file.buffer.subarray(0, 5);
  const validPDF = extension === ".pdf" && magic.toString("ascii") === "%PDF-";
  const validDOCX = extension === ".docx" && magic.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4]));
  if (!validPDF && !validDOCX) throw new AppError("Choose a valid PDF or DOCX CV", 400);

  const { candidates, directory } = await readQueue(prisma, user);
  const candidate = requireMissing(candidates, directory, user, id);
  const prepared = await candidateResumeService.storeAndBuildPatch(candidate, file, user, { localEvidenceOnly: true });
  const version = prepared.parsedData?.originalResume as CandidateResumeVersion;
  const extraction = {
    ...prepared.parsedData?.resumeExtraction as Record<string, unknown>,
    resumeText: prepared.parsedData?.resumeText
  };
  const parsingStatus = prepared.parsingStatus === "FAILED" ? "FAILED" : "COMPLETED";
  try {
    await prisma.$transaction(async db => {
      const latest = await readQueue(db, user);
      const current = requireMissing(latest.candidates, latest.directory, user, id);
      const patch = buildDataPreservingResumePatch(current, version, extraction, parsingStatus, user, version.uploadedAt);
      const receipts = await stageOriginals(user, [file], "profile", undefined, id, db);
      if (receipts.length !== 1) throw new AppError("CV backup could not be queued", 503);
      await bindOriginal(id, version.storedFileName, file.buffer, db);

      // Only update attachment fields and leave the raw profile and other rows intact.
      const updated = { ...current, ...patch, updatedAt: new Date().toISOString() };
      await db.runtimeState.update({
        where: { key: "candidate-store" },
        data: { value: { ...latest.pool, candidates: latest.candidates.map(item => item === current ? updated : item) } as unknown as Prisma.InputJsonValue }
      });
    });
  } catch (error) {
    await rm(resolveRuntimeDataPath(path.join("resumes", version.storedFileName)), { force: true }).catch(() => undefined);
    throw error;
  }
  wakeBackup();
  return { id, parsingStatus };
}
