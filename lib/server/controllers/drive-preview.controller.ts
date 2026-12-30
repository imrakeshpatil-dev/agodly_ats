import type { Request, Response } from "express";
import { AppError } from "../middleware/error.middleware";
import type { AuthenticatedRequest } from "../middleware/auth.middleware";
import { runtimeStateService } from "../services/runtime-state.service";
import { prisma } from "../services/prisma.service";
import { readDriveConfig } from "../services/drive/drive-config";
import { ReadOnlyDriveClient, serviceAccountToken } from "../services/drive/drive-client";
import { previewDriveFolders } from "../services/drive/drive-preview";
import { checkDriveLedger, previewFingerprint } from "../services/drive/drive-ledger";
import { logger } from "../utils/logger";

import { verifyDriveAccess, type Staff } from "../services/drive/drive-access";
export { verifyDriveAccess };

const directory = async () => {
  // Read current staff directly, avoiding cached session roles and legacy file seeding.
  const state = await runtimeStateService.get<{ users?: Staff[] }>("app-state");
  return Array.isArray(state?.users) ? state.users : [];
};

let busy = false;
let attempts: number[] = [];

async function discover(req: Request, res: Response, sync: boolean) {
  const user = (req as Partial<AuthenticatedRequest>).authUser;
  if (!user || user.id === "usr-admin" || !["CEO", "Managing Director"].includes(user.role)) {
    throw new AppError("Executive access required", 403);
  }
  if (sync && !/^[a-f0-9]{64}$/.test(String(req.body?.previewId || ""))) {
    throw new AppError("Preview the file list before syncing", 400);
  }
  let config: ReturnType<typeof readDriveConfig>;
  try { config = readDriveConfig(); } catch { throw new AppError("Drive discovery is disabled or needs configuration", 503); }
  verifyDriveAccess(user, await directory(), config.folders);
  attempts = attempts.filter((time) => time > Date.now() - 60_000);
  if (busy || attempts.length >= 10) throw new AppError("Drive discovery is busy. Try again shortly.", 429);
  attempts.push(Date.now());
  busy = true;
  const audit = { actorId: user.id, operation: sync ? "sync" : "preview" };
  try {
    let token: Promise<string> | undefined;
    const client = new ReadOnlyDriveClient(() => token ||= serviceAccountToken(config.credentialsPath));
    const files = await previewDriveFolders(config.folders, (folder) => client.listFolder(folder), config.maxBytes);
    const previewId = previewFingerprint(files, user.id);
    if (sync && req.body.previewId !== previewId) throw new AppError("The file list changed. Preview it again before syncing.", 409);
    verifyDriveAccess(user, await directory(), config.folders);
    const result = await checkDriveLedger(prisma, files, user.id, sync);
    logger.info("Drive discovery completed", { ...audit, added: result.added, detected: files.reduce((n, f) => n + f.files.length, 0) });
    res.status(200).json({ success: true, previewOnly: !sync, previewId, ...result });
  } catch (error) {
    logger.warn("Drive discovery failed", audit);
    if (error instanceof AppError) throw error;
    throw new AppError("Drive discovery failed. Check folder access and retry.", 502);
  } finally {
    busy = false;
  }
}

export const previewDriveIngestion = (req: Request, res: Response) => discover(req, res, false);
export const syncDriveDiscovery = (req: Request, res: Response) => discover(req, res, true);
