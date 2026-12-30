import { stagedInbox } from "./drive-source";
import { recordIntent, recoverInterruptedImports } from "./recovery";
import { mkdir, unlink, open } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { AuthUser } from "../auth.service";
import { AppError } from "../../middleware/error.middleware";
import { resolveRuntimeDataPath } from "../../utils/runtime-data";
import { candidateStoreService } from "../candidate-store.service";
import { prisma } from "../prisma.service";
import { driveLedgerKey } from "../drive/drive-ledger";
import { verifyDriveAccess } from "../drive/drive-access";
import { mockFolders, type InboxFile, type InboxSource } from "./mock-source";
import { mockIngestionEnabled } from "./mock-config";
import { assessEvidence, checksum, extractEvidence, type Assessment, type Evidence } from "./extraction";

type Tx = Prisma.TransactionClient;
type Staff = Record<string, unknown>;
type Status = "PENDING" | "IMPORTED" | "DISMISSED";
interface Review extends Assessment {
  status: Status;
  fileId: string;
  version: string;
  fileName: string;
  ownerUserId: string;
  uploadedByUserId: string;
  uploadedAt: string;
  evidence: Evidence;
  revision: string;
  detectedAt: string;
  candidateId?: string;
  history: { actorId: string; action: string; at: string }[];
}

const invalid = () => new AppError("The review changed. Refresh the queue and check it again.", 409);
const json = (data: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(data));
const keyOf = (file: InboxFile) => driveLedgerKey(file.id, file.version);
const event = (user: AuthUser, action: string) => ({ actorId: user.id, action, at: new Date().toISOString() });
const maxBytes = () => {
  const mb = Number(process.env.CV_INGESTION_MAX_FILE_SIZE_MB ?? 10);
  if (!Number.isInteger(mb) || mb < 1 || mb > 10) throw new AppError("Invalid ingestion limit", 503);
  return mb * 1024 * 1024;
};

export async function authorizeMockExecutive(tx: Tx, user: AuthUser) {
  if (!mockIngestionEnabled()) throw new AppError("Mock ingestion is disabled", 404);
  const marker = await tx.runtimeState.findUnique({ where: { key: "mock-ingestion:sandbox" } });
  if (marker?.value !== "synthetic-only-v1") throw new AppError("Isolated demo database required", 403);
  const row = await tx.runtimeState.findUnique({ where: { key: "app-state" } });
  const users = (row?.value as unknown as { users?: Staff[] })?.users || [];
  verifyDriveAccess(user, users, mockFolders);
  return users;
}

function identify(file: InboxFile) {
  const mapping = mockFolders.find((entry) => entry.folderId === file.folderId);
  if (!mapping || !Number.isFinite(Date.parse(file.uploadedAt)) || !file.version || !file.id || !mockFolders.some((entry) => entry.ownerUserId === file.uploadedByUserId)) {
    throw new AppError("Unrecognised upload source", 409);
  }
  return mapping.ownerUserId;
}

function revisionOf(file: InboxFile, owner: string, evidence: Evidence) {
  return checksum(JSON.stringify([file.id, file.name, file.version, file.folderId, file.uploadedByUserId,
    file.uploadedAt, owner, file.mimeType, file.size, evidence]));
}

function present(key: string, row: Review, users: Staff[], actor: AuthUser) {
  const person = (id: string) => String(users.find((user) => user.id === id)?.name || "Unknown");
  const profile = row.evidence.input;
  return {
    uploaderId: row.uploadedByUserId, outcome: row.evidence.outcome || (profile ? "EXTRACTED" : "INCOMPLETE"),
    key, status: row.status, classification: row.classification, reason: row.reason,
    fileName: row.fileName, owner: person(row.ownerUserId), uploader: person(row.uploadedByUserId),
    version: row.version, uploadedAt: row.uploadedAt,
    reviewId: checksum(JSON.stringify([actor.id, key, row.revision, row.classification, row.status])),
    profile: profile && {
      name: profile.name, email: profile.email, phone: profile.phone, role: profile.currentRole,
      company: profile.currentCompany, skills: profile.skills, experience: profile.experienceYears,
      education: profile.education, location: profile.location, projects: profile.parsedData?.projects,
      certifications: profile.parsedData?.certifications, commercial: profile.parsedData?.commercial
    },
    history: row.history.map((item) => ({ ...item, actor: person(item.actorId) }))
  };
}

const prefix = "drive-ingestion:v1:";
async function rowsIn(tx: Tx) {
  const rows = await tx.runtimeState.findMany({ where: { key: { startsWith: prefix } }, orderBy: { key: "asc" } });
  // Discovery entries contain no CV. Promote eligible entries during the
  // transaction below, never present bare metadata as a completed review.
  const reviews = new Map<string,Review>();
  const discovered = new Map<string,{ownerUserId:string; status:string}>();
  for (const row of rows) {
    const value = row.value as unknown as Review;
    if (value?.history && value.evidence) reviews.set(row.key,value);
    else discovered.set(row.key,value);
  }
  return {reviews, discovered};
}

async function save(tx: Tx, key: string, row: Review) {
  await tx.runtimeState.update({ where: { key }, data: { value: json(row) } });
}

export async function presentedQueue(tx: Tx, users: Staff[], user: AuthUser) {
  return [...(await rowsIn(tx)).reviews].map(([key, row]) => present(key, row, users, user))
    .sort((a, b) => Number(b.classification === "NEW") - Number(a.classification === "NEW") ||
      a.fileName.localeCompare(b.fileName));
}

// Only the server supplies a source. The HTTP endpoint accepts neither file bytes
// nor candidate fields. Discovery and approval are separate, manual operations.
export class MockIngestionWorker {
  constructor(private readonly source: InboxSource = stagedInbox) {}

  async queue(user: AuthUser) {
    return prisma.$transaction(async (tx) => {
      const users = await authorizeMockExecutive(tx, user);
      return presentedQueue(tx, users, user);
    });
  }

  async preview(user: AuthUser) {
    return this.processBatch(user, true);
  }

  async scan(user: AuthUser, previewId?: string) {
    return this.processBatch(user, false, previewId);
  }

  private async processBatch(user: AuthUser, preview: boolean, previewId?: string) {
    await prisma.$transaction((tx) => authorizeMockExecutive(tx, user));
    if (!preview) await recoverInterruptedImports();
    // Earliest upload wins within a batch regardless of folder or page order.
    const files = [...await this.source()].sort((a,b) => Date.parse(a.uploadedAt) - Date.parse(b.uploadedAt)
      || a.id.localeCompare(b.id));
    if (files.length > 50 || new Set(files.map(keyOf)).size !== files.length) throw new AppError("Invalid mock batch", 409);
    const batch: { file: InboxFile; ownerUserId: string; evidence: Evidence; revision: string }[] = [];
    for (const file of files) {
      const ownerUserId = identify(file);
      const evidence = await extractEvidence(file, maxBytes());
      batch.push({ file, ownerUserId, evidence, revision: revisionOf(file, ownerUserId, evidence) });
    }
    return prisma.$transaction(async (tx) => {
      const users = await authorizeMockExecutive(tx, user);
      const { reviews:rows, discovered } = await rowsIn(tx);
      const previousCount = rows.size;
      const changes = new Map<string, Review>();
      const existingKeys = new Set(rows.keys());
      const { candidates } = await candidateStoreService.transactionPool(tx);
      const pool: Parameters<typeof assessEvidence>[1] = [...candidates];
      for (const row of rows.values()) {
        if (row.status === "PENDING" && row.classification === "NEW" && row.evidence.input) {
          pool.push(row.evidence.input);
        }
      }
      for (const { file, ownerUserId, evidence, revision } of batch) {
        const key = keyOf(file);
        const existing = rows.get(key);
        if (existing) {
          if (existing.status === "PENDING" && existing.revision !== revision) {
            changes.set(key, { ...existing, classification: "REVIEW", reason: "Source or ownership changed. Verify the upload.",
              history: [...existing.history, event(user, "Source mismatch")] });
          }
          continue;
        }
        if (discovered.has(key)) {
          const metadata = discovered.get(key);
          if (!metadata || metadata.ownerUserId !== ownerUserId || !["DETECTED", "REVIEW", "UNSUPPORTED"].includes(metadata.status) ||
              (metadata.status !== "DETECTED" && evidence.input)) {
            throw new AppError("Discovery and review disagree. Check ownership and version.", 409);
          }
        }
        let assessment = assessEvidence(evidence, pool);
        const prior = [...rows.values()].find((row) => row.fileId === file.id);
        if (prior && (prior.ownerUserId !== ownerUserId || assessment.classification === "NEW")) {
          assessment = { classification: "REVIEW", reason: "This file has an earlier version. Verify identity and original ownership." };
        }
        const entry: Review = {
          ...assessment, revision, ownerUserId, uploadedAt: file.uploadedAt, uploadedByUserId: file.uploadedByUserId,
          status: "PENDING", fileId: file.id, fileName: file.name, version: file.version,
          evidence, detectedAt: new Date().toISOString(), history: [event(user, "Scanned")]
        };
        changes.set(key, entry);
        rows.set(key, entry);
        if (assessment.classification === "NEW" && evidence.input) {
          pool.push(evidence.input);
        }
      }
      const files = batch.map(({ file, revision, ownerUserId }) => {
        const key = keyOf(file);
        const record = changes.get(key) || rows.get(key)!;
        return { revision, status: record.status, classification: record.classification,
          fileName: file.name, owner: String(users.find(u => u.id === ownerUserId)?.name || "Unknown"),
          change: !existingKeys.has(key) ? "New" : changes.has(key) ? "Changed" : "Recorded" };
      });
      const fingerprint = checksum(JSON.stringify([user.id, files]));
      const result = { previewId: fingerprint, files: files.map(({ fileName, owner, change, classification }) =>
        ({ fileName, owner, change, classification })), added: rows.size - previousCount };
      if (preview) return result;
      if (previewId !== undefined && previewId !== fingerprint) throw new AppError("The inbox changed. Preview it again.", 409);
      for (const [key, entry] of changes) {
        if (existingKeys.has(key) || discovered.has(key)) await save(tx, key, entry);
        else await tx.runtimeState.create({ data: { key, value: json(entry) } });
      }
      await tx.runtimeState.create({ data: { key: "drive-sync:v1:" + randomUUID(),
        value: { ...event(user, "Mock scan"), detected: batch.length, added: result.added } } });
      return result;
    });
  }

  async decide(user: AuthUser, key: string, reviewId: string, action: "approve" | "dismiss") {
    if (!/^drive-ingestion:v1:[a-f0-9]{64}$/.test(key) || !/^[a-f0-9]{64}$/.test(reviewId) ||
        !["approve", "dismiss"].includes(action)) throw new AppError("Invalid review action", 400);
    const read = async (tx: Tx) => {
      const users = await authorizeMockExecutive(tx, user);
      const stored = await tx.runtimeState.findUnique({ where: { key } });
      const row = stored?.value as unknown as Review;
      if (!row?.history || row.status !== "PENDING" || present(key, row, users, user).reviewId !== reviewId) throw invalid();
      return { users, row };
    };
    if (action === "dismiss") {
      return prisma.$transaction(async (tx) => {
        const { row } = await read(tx);
        await save(tx, key, { ...row, status: "DISMISSED", history: [...row.history, event(user, "Dismissed")] });
        return "Dismissed. No candidate was created.";
      });
    }
    const { row: before } = await prisma.$transaction(read);
    if (before.classification !== "NEW") throw new AppError("This file cannot be imported without further review", 409);
    const file = (await this.source(before.fileId)).find((entry) => keyOf(entry) === key);
    if (!file || identify(file) !== before.ownerUserId) throw invalid();
    const evidence = await extractEvidence(file, maxBytes());
    const input = evidence.input;
    if (!input || revisionOf(file, before.ownerUserId, evidence) !== before.revision) throw invalid();

    // Store the original before the DB commit. A rollback removes only this
    // attempt's unique file. No previously saved CV is overwritten or deleted.
    const dir = resolveRuntimeDataPath("resumes");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const ext = file.mimeType === "application/pdf" ? "pdf" : "docx";
    const storedFileName = "agent-" + randomUUID() + "." + ext;
    const absolute = path.join(dir, storedFileName);
    const resumeUrl = path.relative(process.cwd(), absolute).replaceAll("\\", "/");
    if (resumeUrl.length > 220) throw new AppError("Local storage path is too long", 409);
    const claim = await recordIntent(key, storedFileName);
    let created = false;
    try {
      const handle = await open(absolute, "wx", 0o600);
      created = true;
      try {
        await handle.writeFile(file.bytes);
        await handle.sync();
      } finally { await handle.close(); }
      const result = await prisma.$transaction(async (tx) => {
        const { users, row } = await read(tx);
        const { candidates } = await candidateStoreService.transactionPool(tx);
        const assessment = assessEvidence(evidence, candidates);
        if (assessment.classification !== "NEW") {
          await save(tx, key, { ...row, ...assessment, history: [...row.history, event(user, "Blocked after duplicate check")] });
          return false;
        }
        const name = (id: string) => String(users.find((record) => record.id === id)?.name || "");
        const version = { versionId: randomUUID(), fileName: file.name, fileType: ext.toUpperCase(),
          storedFileName, resumeUrl, mimeType: file.mimeType, sizeBytes: file.bytes.length,
          uploadedAt: file.uploadedAt, uploadedByUserId: file.uploadedByUserId, uploadedBy: name(file.uploadedByUserId) };
        const candidate = await candidateStoreService.addReviewedCandidate(tx, {
          ...input, resumeUrl, ownerUserId: row.ownerUserId, assignedRecruiterId: row.ownerUserId,
          uploadedByUserId: row.uploadedByUserId, recruiter: name(row.ownerUserId),
          parsedData: {
            ...input.parsedData, originalResume: version, resumeVersions: [version], cvVersion: row.version,
            ingestionReference: key, originalOwnerUserId: row.ownerUserId, originalUploadDate: row.uploadedAt,
            timeline: [{ id: randomUUID(), eventType: "CV imported", timestamp: new Date().toISOString(),
              user: user.name, currentStage: "Identified", remarks: "Approved after mock CV review" }]
          }
        });
        await save(tx, key, { ...row, status: "IMPORTED", candidateId: candidate.id,
          history: [...row.history, event(user, "Approved and imported")] });
        if ((await tx.runtimeState.deleteMany({where:claim})).count !== 1) throw invalid();
        return true;
      });
      return result ? "Candidate imported into the local demo." : "A match appeared during review. Import blocked.";
    } finally {
      // A committed transaction has already removed its intent. An uncertain
      // database result must never cause deletion of a committed original.
      if (await prisma.runtimeState.findFirst({where:claim})) {
        if (created) await unlink(absolute);
        await prisma.runtimeState.deleteMany({where:claim});
      }
    }
  }
}
