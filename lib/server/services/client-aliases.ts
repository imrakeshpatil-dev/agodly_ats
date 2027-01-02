import type { Prisma } from "@prisma/client";
import { AppError } from "../middleware/error.middleware";
import type { AppStateStorePayload } from "../types/app-state";
import { prisma } from "./prisma.service";

type Row = Record<string, unknown>;
export type ClientLink = { alias: string; clientId: string; draftIds: string[]; retiredId?: string; clientName?: string };
export type Redirect = ClientLink & { retiredId: string; clientName: string };
export const clientLinksKey = "sheet-intake:client-links";
export const clientKey = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

export async function clientLinks(tx: Prisma.TransactionClient = prisma) {
  const record = await tx.runtimeState.findUnique({ where: { key: clientLinksKey } });
  return (record?.value ?? []) as ClientLink[];
}

export async function aliasesForClients(clients: Row[]) {
  const visible = new Set(clients.map(c => c.id));
  return (await clientLinks()).filter(link => visible.has(link.clientId))
    .map(({ alias, clientId }) => ({ alias, clientId }));
}

// Names are resolved at intake. Elsewhere accept only specific IDs that were
// retired in a verified merge, never an arbitrary name supplied as an ID.
export async function currentClientId(id: string | null, tx: Prisma.TransactionClient = prisma) {
  if (!id) return id;
  return (await clientLinks(tx)).find(link => link.retiredId === id)?.clientId ?? id;
}

export const isRedirect = (link: ClientLink): link is Redirect => !!link.retiredId && !!link.clientName;
const record = (value: unknown): value is Row => !!value && typeof value === "object" && !Array.isArray(value);

// Change only operational client fields. In particular, leave CV evidence,
// employer names, notes, audit snapshots and integration credentials alone.
export function redirectReference(row: unknown, link: Redirect) {
  if (!record(row) || String(row.clientId ?? "").trim() !== link.retiredId) return 0;
  row.clientId = link.clientId;
  if ("clientName" in row) row.clientName = link.clientName;
  return 1;
}

export function redirectProfile(data: unknown, link: Redirect) {
  if (!record(data)) return 0;
  let count = redirectReference(data.deployment, link);
  for (const field of ["stageHistory", "timeline", "submissions"]) {
    const rows = data[field];
    if (Array.isArray(rows)) for (const row of rows) count += redirectReference(row, link);
  }
  return count;
}

export async function normalizeProfileClients(data: unknown) {
  if (record(data)) for (const link of (await clientLinks()).filter(isRedirect)) redirectProfile(data, link);
}

export function redirectBulkReferences(snapshot: unknown, link: Redirect) {
  if (!record(snapshot)) return;
  for (const field of ["candidateNotes", "duplicates", "results", "blockedDuplicates"]) {
    const rows = snapshot[field];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (!record(row)) continue;
      for (const candidate of [row, row.duplicateCandidate, row.candidate]) {
        if (record(candidate)) redirectProfile(candidate.parsedData, link);
      }
    }
  }
}

// Full-state browser sync can arrive from a tab opened before the merge.
// Discard stale directory entries, never copy their metadata onto the survivor.
export async function guardClientSync(payload: AppStateStorePayload, directory: Row[]) {
  const rules = await clientLinks();
  if (!rules.length) return;
  const existing = new Map(directory.map(client => [client.id, client]));
  for (const link of rules) {
    const target = existing.get(link.clientId);
    const name = clientKey(String(target?.name || link.clientName || ""));
    const reserved = new Set([link.alias, name].filter(Boolean));
    const stale = link.retiredId && payload.clients?.some(row => String(row.id ?? "").trim() === link.retiredId);
    if (payload.clients) payload.clients = payload.clients.filter(row => {
      const id = String(row.id ?? "").trim();
      const key = clientKey(String(row.name ?? ""));
      if (id === link.clientId) return !stale && key === name;
      if (id === link.retiredId) return false;
      if (!reserved.has(key)) return true;
      // A newly invented client ID cannot take over an existing record.
      if (existing.has(id) && !reserved.has(clientKey(String(existing.get(id)?.name)))) {
        throw new AppError("That client name is reserved for an existing client.", 409);
      }
      if (id && !existing.has(id) && [payload.placements, payload.interviews, payload.jobs]
        .some(rows => rows?.some(row => row.clientId === id))) {
        throw new AppError("Refresh the client list and select the existing client.", 409);
      }
      return false;
    });
    if (!isRedirect(link)) continue;
    for (const rows of [payload.placements, payload.interviews, payload.jobs]) {
      for (const row of rows || []) redirectReference(row, link);
    }
    redirectBulkReferences(payload.bulkUpload, link);
  }
}
