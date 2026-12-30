import { createHash, randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { DrivePreview } from "./drive-preview";

const digest = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex");

export function driveLedgerKey(fileId: string, version: string): string {
  if (!fileId || !version) throw new Error("File ID and version are required");
  return `drive-ingestion:v1:${digest([fileId, version])}`;
}

// Bind manual discovery to the exact list shown, independent of Drive page order.
export function previewFingerprint(folders: DrivePreview, actorId: string) {
  return digest([actorId, folders.map(({ ownerUserId, files }) =>
    [ownerUserId, files.map((file) => digest(file)).sort()])]);
}

type Entry = { ownerUserId: string; status: "DETECTED" | "REVIEW" | "UNSUPPORTED" | "CLAIMED" };
type Db = Pick<PrismaClient, "$transaction">;

export async function checkDriveLedger(db: Db, folders: DrivePreview, actorId: string, sync: boolean) {
  const items = folders.flatMap(({ ownerUserId, files }) => files.map((file) => ({
    key: file.version ? driveLedgerKey(file.id, file.version) : null,
    value: {
      ownerUserId,
      status: file.eligibility === "supported" ? "DETECTED" : file.eligibility.toUpperCase(),
      detectedAt: new Date().toISOString()
    }
  })));
  const known = new Map<string, Entry>();
  let added = 0;
  // One transaction per scan. A competing insert cannot overwrite an existing
  // owner or reset a claimed version. A failed scan commits no partial batch.
  await db.$transaction(async (tx) => {
    for (let i = 0; i < items.length; i += 200) {
      const batch = items.slice(i, i + 200);
      const keys = batch.flatMap(({ key }) => key ? [key] : []);
      if (!keys.length) continue;
      const existing = await tx.runtimeState.findMany({ where: { key: { in: keys } } });
      for (const row of existing) known.set(row.key, row.value as unknown as Entry);
      if (!sync) continue;
      const data = batch.flatMap(({ key, value }) => key && !known.has(key) ? [{ key, value }] : []);
      if (data.length) added += (await tx.runtimeState.createMany({ data })).count;
    }
    if (sync) {
      await tx.runtimeState.create({ data: {
        key: `drive-sync:v1:${randomUUID()}`,
        value: { actorId, detected: items.length, added, syncedAt: new Date().toISOString() }
      } });
    }
  }, { timeout: 15_000 });
  return {
    added,
    folders: folders.map(({ ownerUserId, files }) => ({
      ownerUserId,
      files: files.map(({ id, version, name, eligibility }) => {
        const previous = version && known.get(driveLedgerKey(id, version));
        const tracking = !version ? "Version missing" : !previous ? (sync ? "Recorded" : "New version")
          : previous.ownerUserId !== ownerUserId ? "Owner conflict" : "Already recorded";
        return { name, eligibility, tracking };
      })
    }))
  };
}

// Phase C can claim only an eligible, previously recorded version. A restart
// cannot reacquire it. Ambiguous interrupted work needs explicit reconciliation.
export async function claimDriveVersion(db: Db, fileId: string, version: string, ownerUserId: string) {
  const key = driveLedgerKey(fileId, version);
  return db.$transaction(async (tx) => {
    const row = await tx.runtimeState.findUnique({ where: { key } });
    const entry = row?.value as unknown as Entry | undefined;
    if (!row || entry?.status !== "DETECTED" || entry.ownerUserId !== ownerUserId) return false;
    const result = await tx.runtimeState.updateMany({
      where: { key, updatedAt: row.updatedAt },
      data: { value: { ...entry, status: "CLAIMED", claimedAt: new Date().toISOString() } }
    });
    return result.count === 1;
  });
}
