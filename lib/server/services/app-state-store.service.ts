import { AppError } from "../middleware/error.middleware";
import { prisma } from "./prisma.service";
import type { Prisma } from "@prisma/client";
import { clientKey, guardClientSync } from "./client-aliases";
import { promises as fs } from "fs";
import path from "path";

import { AppStateSnapshot, AppStateStorePayload } from "../types/app-state";
import { mergeRowsByIdentity } from "../utils/record-merge";
import { resolveRuntimeDataPath } from "../utils/runtime-data";
import { runtimeStateService } from "./runtime-state.service";

interface AppStateStoreFile {
  bulkUpload: Record<string, unknown>;
  bulkUploadByUser: Record<string, Record<string, unknown>>;
  users: Array<Record<string, unknown>>;
  clients: Array<Record<string, unknown>>;
  jobs: Array<Record<string, unknown>>;
  interviews: Array<Record<string, unknown>>;
  placements: Array<Record<string, unknown>>;
  activities: Array<Record<string, unknown>>;
}

class AppStateStoreService {
  private readonly stateKey = "app-state";
  private readonly filePath: string;
  private initialized = false;
  private state: AppStateStoreFile = createDefaultState();

  constructor() {
    this.filePath = resolveRuntimeDataPath("app-state.json");
  }

  async getSnapshot(
    candidates: AppStateSnapshot["candidates"],
    options: { bulkUploadOwnerId?: string } = {}
  ): Promise<AppStateSnapshot> {
    await this.ensureLoaded();

    const ownerId = normalizeOwnerId(options.bulkUploadOwnerId);
    const bulkUpload = ownerId
      ? { ...(this.state.bulkUploadByUser[ownerId] || {}) }
      : mergeBulkUploadSnapshots([this.state.bulkUpload, ...Object.values(this.state.bulkUploadByUser)]);

    return {
      bulkUpload,
      users: this.state.users.map(sanitizeUserForSnapshot),
      candidates: candidates.map((item) => ({ ...item })),
      clients: await this.getClients(),
      jobs: this.state.jobs.map((item) => ({ ...item })),
      interviews: this.state.interviews.map((item) => ({ ...item })),
      placements: this.state.placements.map((item) => ({ ...item })),
      activities: this.state.activities.map((item) => ({ ...item }))
    };
  }

  async getUsers(): Promise<Array<Record<string, unknown>>> {
    await this.ensureLoaded();
    return this.state.users.map((item) => ({ ...item }));
  }

  async getJobs(): Promise<Array<Record<string, unknown>>> {
    await this.ensureLoaded();
    return this.state.jobs.map((item) => ({ ...item }));
  }

  async getClients(): Promise<Array<Record<string, unknown>>> {
    await this.ensureLoaded();
    await this.readCurrentDirectory(prisma);
    return this.state.clients.map((item) => ({ ...item }));
  }

  async getJobReferences(jobId: string): Promise<{ interviews: number; submissions: number }> {
    await this.ensureLoaded();
    const wantedId = String(jobId || "").trim();
    return {
      interviews: this.state.interviews.filter((item) => String(item.jobId || "").trim() === wantedId).length,
      submissions: this.state.placements.filter((item) => String(item.jobId || "").trim() === wantedId).length
    };
  }

  async mirrorJobs(jobs: Array<Record<string, unknown>>): Promise<void> {
    await this.ensureLoaded();
    this.state.jobs = normalizeRows(jobs, []);
    await this.persist();
  }

  // Resolve both identifiers and change the password on the current record.
  // Writing a cached snapshot here could revert a role change from another worker.
  async setUserPassword(
    identifier: { id?: string; email?: string },
    passwordHash: string
  ): Promise<boolean> {
    const wantedId = String(identifier.id || "").trim();
    const wantedEmail = String(identifier.email || "").trim().toLowerCase();
    if ((!wantedId && !wantedEmail) || wantedId === "usr-admin") return false;

    await this.ensureLoaded();
    const updated = await prisma.$transaction(async db => {
      const where = { key: this.stateKey };
      const state = (await db.runtimeState.findUnique({ where }))?.value;
      if (!state || typeof state !== "object" || Array.isArray(state) || !Array.isArray(state.users)) return null;
      const users = state.users.filter((item): item is Prisma.JsonObject =>
        item !== null && typeof item === "object" && !Array.isArray(item));
      const matches = users.filter(item => {
        const email = String(item.email || "").trim().toLowerCase();
        const id = String(item.id || email).trim();
        return id !== "usr-admin" && (!wantedId || id === wantedId) && (!wantedEmail || email === wantedEmail);
      });
      if (matches.length !== 1) return null;

      const user = matches[0];
      user.passwordHash = passwordHash;
      user.passwordSetAt = new Date().toISOString();
      user.authProvider = "password";
      delete user.password;
      await db.runtimeState.update({ where, data: { value: state } });
      return users;
    });
    if (!updated) return false;
    this.state.users = updated;
    return true;
  }

  async updateState(payload: AppStateStorePayload): Promise<void> {
    await this.ensureLoaded();
    if (payload.clients) {
      await this.readCurrentDirectory(prisma);
      const names = new Map(this.state.clients.filter(c => String(c.id).startsWith("bd-client-"))
        .map(c => [clientKey(String(c.name)), c.id]));
      if (payload.clients.some(c => {
        const existingId = names.get(clientKey(String(c.name)));
        return existingId && existingId !== c.id;
      })) throw new AppError("This client was already onboarded. Refresh the client list.",409);
    }
    await guardClientSync(payload, this.state.clients);

    if (payload.bulkUpload && typeof payload.bulkUpload === "object" && !Array.isArray(payload.bulkUpload)) {
      this.state.bulkUpload = { ...payload.bulkUpload };
    }

    this.state.clients = mergeRowsByIdentity(payload.clients, this.state.clients);
    this.state.jobs = mergeRowsByIdentity(payload.jobs, this.state.jobs, { preferNewestUpdatedAt: true });
    this.state.interviews = mergeRowsByIdentity(payload.interviews, this.state.interviews);
    this.state.placements = mergeRowsByIdentity(payload.placements, this.state.placements);
    this.state.activities = mergeRowsByIdentity(payload.activities, this.state.activities);

    await this.persist(payload.users);
  }

  async updateBulkUploadForUser(ownerId: string, bulkUpload: Record<string, unknown>): Promise<void> {
    await this.ensureLoaded();

    const normalizedOwnerId = normalizeOwnerId(ownerId);
    if (!normalizedOwnerId) return;

    this.state.bulkUploadByUser[normalizedOwnerId] = normalizeBulkUploadSnapshot(bulkUpload);
    await this.persist();
  }

  async removeCandidateReferences(candidateId: string): Promise<{ placements: number; interviews: number; activities: number }> {
    await this.ensureLoaded();

    const id = String(candidateId || "").trim();
    if (!id) return { placements: 0, interviews: 0, activities: 0 };

    const removeMatchingCandidate = (rows: Array<Record<string, unknown>>) => {
      const retained = rows.filter((item) => String(item.candidateId || "").trim() !== id);
      return { retained, removed: rows.length - retained.length };
    };

    const placements = removeMatchingCandidate(this.state.placements);
    const interviews = removeMatchingCandidate(this.state.interviews);
    const activities = removeMatchingCandidate(this.state.activities);
    this.state.placements = placements.retained;
    this.state.interviews = interviews.retained;
    this.state.activities = activities.retained;
    this.state.bulkUpload = removeBulkCandidateReferences(this.state.bulkUpload, id);
    this.state.bulkUploadByUser = Object.fromEntries(
      Object.entries(this.state.bulkUploadByUser).map(([ownerId, snapshot]) => [ownerId, removeBulkCandidateReferences(snapshot, id)])
    );

    await this.persist();
    return { placements: placements.removed, interviews: interviews.removed, activities: activities.removed };
  }

  async recordBulkUploadForUser(ownerId: string, bulkUpload: Record<string, unknown>): Promise<void> {
    await this.ensureLoaded();

    const normalizedOwnerId = normalizeOwnerId(ownerId);
    if (!normalizedOwnerId) return;

    const current = this.state.bulkUploadByUser[normalizedOwnerId] || {};
    const incoming = normalizeBulkUploadSnapshot(bulkUpload);
    this.state.bulkUploadByUser[normalizedOwnerId] = {
      ...current,
      ...incoming,
      results: mergeBulkRows([incoming, current], "results"),
      blockedDuplicates: mergeBulkRows([incoming, current], "blockedDuplicates"),
      duplicates: mergeBulkRows([incoming, current], "duplicates", "duplicateCandidate"),
      candidateNotes: mergeBulkRows([incoming, current], "candidateNotes")
    };
    await this.persist();
  }

  private async ensureLoaded(): Promise<void> {
    if (this.initialized) return;

    try {
      const stored = await runtimeStateService.get<Partial<AppStateStoreFile>>(this.stateKey);
      if (stored) {
        this.state = normalizeStateFile(stored);
        this.initialized = true;
        return;
      }
    } catch {
      await this.loadLegacyFile();
      this.initialized = true;
      return;
    }

    await this.loadLegacyFile();
    this.initialized = true;
  }

  // BD onboarding commits a new client in a separate request. Preserve that
  // addition even when an older, already-loaded worker saves an ATS snapshot.
  private async readCurrentDirectory(tx: Prisma.TransactionClient) {
    const [saved] = await tx.$queryRaw<Array<{ clients: string | null; users: string | null }>>`
      SELECT json_extract(value, '$.clients') AS clients, json_extract(value, '$.users') AS users
      FROM RuntimeState WHERE key = 'app-state'`;
    const clients = normalizeRows(JSON.parse(saved?.clients || "[]"), []);
    for (const row of clients) {
      if (String(row.id).startsWith("bd-client-") && !this.state.clients.some(c => c.id === row.id)) {
        this.state.clients.push({ ...row });
      }
    }
    return saved?.users ? normalizeRows(JSON.parse(saved.users), []) : null;
  }

  private async persist(userUpdates?: AppStateStorePayload["users"]): Promise<void> {
    await prisma.$transaction(async tx => {
      const committedUsers = await this.readCurrentDirectory(tx);
      this.state.users = mergeUserRowsPreservingSecrets(userUpdates, committedUsers ?? this.state.users);
      const value = JSON.parse(JSON.stringify(this.state)) as Prisma.InputJsonValue;
      await tx.runtimeState.upsert({
        where: { key: this.stateKey }, create: { key: this.stateKey, value }, update: { value }
      });
    });
  }

  private async loadLegacyFile(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      this.state = normalizeStateFile(JSON.parse(raw) as Partial<AppStateStoreFile>);
    } catch {
      this.state = createDefaultState();
    }

    await this.persist();
  }
}

const normalizeRows = (
  rows: unknown,
  fallback: Array<Record<string, unknown>>
): Array<Record<string, unknown>> => {
  if (!Array.isArray(rows)) return fallback.map((item) => ({ ...item }));
  return rows
    .filter((item) => item && typeof item === "object" && !Array.isArray(item))
    .map((item) => ({ ...(item as Record<string, unknown>) }));
};

const SENSITIVE_USER_FIELDS = new Set(["password", "passwordHash"]);

const sanitizeUserForSnapshot = (user: Record<string, unknown>): Record<string, unknown> => {
  const sanitized: Record<string, unknown> = {};

  Object.entries(user).forEach(([key, value]) => {
    if (SENSITIVE_USER_FIELDS.has(key)) return;
    sanitized[key] = value;
  });

  sanitized.passwordConfigured = Boolean(user.passwordHash || user.password);
  return sanitized;
};

const mergeUserRowsPreservingSecrets = (
  rows: unknown,
  fallback: Array<Record<string, unknown>>
): Array<Record<string, unknown>> => {
  const normalizedRows = Array.isArray(rows) ? normalizeRows(rows, []) : [];
  const existingByIdOrEmail = new Map<string, Record<string, unknown>>();
  const emittedKeys = new Set<string>();

  fallback.forEach((user) => {
    const id = String(user.id || "").trim();
    const email = String(user.email || "").trim().toLowerCase();
    if (id) existingByIdOrEmail.set(`id:${id}`, user);
    if (email) existingByIdOrEmail.set(`email:${email}`, user);
  });

  const mergedUsers = normalizedRows.map((user) => {
    const id = String(user.id || "").trim();
    const email = String(user.email || "").trim().toLowerCase();
    const existing =
      (id ? existingByIdOrEmail.get(`id:${id}`) : undefined) ||
      (email ? existingByIdOrEmail.get(`email:${email}`) : undefined);
    const merged = { ...user };
    if (id) emittedKeys.add(`id:${id}`);
    if (email) emittedKeys.add(`email:${email}`);

    // Older ATS tabs do not recognise BD roles. A full-state sync from one
    // must not turn a BD user into a recruiter or drop the reporting line.
    if (existing && [existing.role, user.role].some(role => role === "BD Manager" || role === "BD Executive")) {
      const savedAt = Date.parse(String(existing.updatedAt ?? "")) || 0;
      const incomingAt = Date.parse(String(user.updatedAt ?? "")) || 0;
      if (incomingAt <= savedAt) return { ...existing };
    }
    if (existing && !("managerId" in user) && user.manager === existing.manager) {
      merged.managerId = existing.managerId;
      merged.managerEmail = existing.managerEmail;
    }
    if (!merged.passwordHash && existing?.passwordHash) {
      merged.passwordHash = existing.passwordHash;
    }
    if (!merged.password && existing?.password) {
      merged.password = existing.password;
    }
    if (!merged.passwordSetAt && existing?.passwordSetAt) {
      merged.passwordSetAt = existing.passwordSetAt;
    }
    if (!merged.authProvider && existing?.authProvider) {
      merged.authProvider = existing.authProvider;
    }

    return merged;
  });

  fallback.forEach((user) => {
    const id = String(user.id || "").trim();
    const email = String(user.email || "").trim().toLowerCase();
    const alreadyEmitted = (id && emittedKeys.has(`id:${id}`)) || (email && emittedKeys.has(`email:${email}`));
    if (!alreadyEmitted) mergedUsers.push({ ...user });
  });

  return mergedUsers;
};

const createDefaultState = (): AppStateStoreFile => ({
  bulkUpload: {},
  bulkUploadByUser: {},
  users: [],
  clients: [],
  jobs: [],
  interviews: [],
  placements: [],
  activities: []
});

const normalizeStateFile = (parsed: Partial<AppStateStoreFile>): AppStateStoreFile => ({
  bulkUpload:
    parsed.bulkUpload && typeof parsed.bulkUpload === "object" && !Array.isArray(parsed.bulkUpload)
      ? { ...parsed.bulkUpload }
      : {},
  bulkUploadByUser: normalizeBulkUploadByUser(parsed.bulkUploadByUser),
  users: normalizeRows(parsed.users, []),
  clients: normalizeRows(parsed.clients, []),
  jobs: normalizeRows(parsed.jobs, []),
  interviews: normalizeRows(parsed.interviews, []),
  placements: normalizeRows(parsed.placements, []),
  activities: normalizeRows(parsed.activities, [])
});

const normalizeOwnerId = (value: unknown): string => String(value || "").trim().toLowerCase();

const normalizeBulkUploadByUser = (value: unknown): Record<string, Record<string, unknown>> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  return Object.entries(value as Record<string, unknown>).reduce<Record<string, Record<string, unknown>>>(
    (normalized, [ownerId, snapshot]) => {
      const key = normalizeOwnerId(ownerId);
      if (!key || !snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return normalized;
      normalized[key] = normalizeBulkUploadSnapshot(snapshot as Record<string, unknown>);
      return normalized;
    },
    {}
  );
};

const normalizeBulkUploadSnapshot = (value: Record<string, unknown>): Record<string, unknown> => ({
  ...value,
  results: normalizeRows(value.results, []).slice(0, 120),
  blockedDuplicates: normalizeRows(value.blockedDuplicates, []).slice(0, 120),
  duplicates: normalizeRows(value.duplicates, []).slice(0, 120),
  candidateNotes: normalizeRows(value.candidateNotes, []).slice(0, 120)
});

const removeBulkCandidateReferences = (snapshot: Record<string, unknown>, candidateId: string): Record<string, unknown> => {
  const removeCandidateRows = (value: unknown): Array<Record<string, unknown>> =>
    normalizeRows(value, []).filter((item) => String(item.id || item.candidateId || "").trim() !== candidateId);
  const removeMatchIds = (value: unknown): Array<Record<string, unknown>> =>
    normalizeRows(value, []).map((item) => ({
      ...item,
      matchedCandidateIds: Array.isArray(item.matchedCandidateIds)
        ? item.matchedCandidateIds.filter((id) => String(id || "").trim() !== candidateId)
        : item.matchedCandidateIds
    }));

  return {
    ...snapshot,
    candidateNotes: removeCandidateRows(snapshot.candidateNotes),
    blockedDuplicates: removeMatchIds(snapshot.blockedDuplicates),
    duplicates: normalizeRows(snapshot.duplicates, []).filter((item) => {
      const duplicate = item.duplicateCandidate;
      return !duplicate || typeof duplicate !== "object" || String((duplicate as Record<string, unknown>).id || "").trim() !== candidateId;
    })
  };
};

export const mergeBulkUploadSnapshots = (
  snapshots: Array<Record<string, unknown>>
): Record<string, unknown> => {
  const valid = snapshots.filter((item) => item && typeof item === "object" && !Array.isArray(item));
  if (!valid.length) return {};
  if (valid.length === 1) return normalizeBulkUploadSnapshot(valid[0]);

  return {
    totalFiles: sumBulkMetric(valid, "totalFiles"),
    pending: sumBulkMetric(valid, "pending"),
    completed: sumBulkMetric(valid, "completed"),
    failed: sumBulkMetric(valid, "failed"),
    blockedCount: sumBulkMetric(valid, "blockedCount"),
    lastRunAt: valid.map((item) => String(item.lastRunAt || "")).sort().at(-1) || "",
    results: mergeBulkRows(valid, "results"),
    blockedDuplicates: mergeBulkRows(valid, "blockedDuplicates"),
    duplicates: mergeBulkRows(valid, "duplicates", "duplicateCandidate"),
    candidateNotes: mergeBulkRows(valid, "candidateNotes")
  };
};

const sumBulkMetric = (snapshots: Array<Record<string, unknown>>, field: string): number =>
  snapshots.reduce((total, snapshot) => total + Math.max(0, Number(snapshot[field] || 0)), 0);

const mergeBulkRows = (
  snapshots: Array<Record<string, unknown>>,
  field: string,
  nestedIdentityField = ""
): Array<Record<string, unknown>> => {
  const rows = snapshots.flatMap((snapshot) => normalizeRows(snapshot[field], []));
  const seen = new Set<string>();

  return rows
    .filter((row) => {
      const identitySource = nestedIdentityField && row[nestedIdentityField] && typeof row[nestedIdentityField] === "object"
        ? row[nestedIdentityField] as Record<string, unknown>
        : row;
      const identity = String(
        identitySource.id || identitySource.email || identitySource.phone || `${identitySource.fileName || ""}:${identitySource.message || ""}`
      ).trim().toLowerCase();
      if (!identity || seen.has(identity)) return false;
      seen.add(identity);
      return true;
    })
    .slice(0, 120);
};

export const appStateStoreService = new AppStateStoreService();
