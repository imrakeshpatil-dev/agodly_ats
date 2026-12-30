import { isAbsolute } from "node:path";

export type DriveFolderMapping = { folderId: string; ownerUserId: string };
export const validDriveId = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{5,200}$/.test(value);

export function readDriveConfig(env: Readonly<Record<string, string | undefined>> = process.env) {
  if (env.GOOGLE_DRIVE_DISCOVERY_ENABLED !== "true") throw new Error("Drive discovery is disabled");
  if ((env.GOOGLE_DRIVE_READ_ONLY ?? "true") !== "true" ||
      (env.GOOGLE_DRIVE_INGESTION_ENABLED ?? "false") !== "false" ||
      (env.AI_EMAIL_SENDING_ENABLED ?? "false") !== "false") {
    throw new Error("Only read-only discovery is supported");
  }
  const maxMB = Number(env.CV_INGESTION_MAX_FILE_SIZE_MB ?? 10);
  if (!Number.isInteger(maxMB) || maxMB < 1 || maxMB > 10) throw new Error("Invalid Drive file size limit");
  const credentialsPath = env.AGODLY_DRIVE_CREDENTIALS_PATH?.trim() || "";
  const raw = env.AGODLY_DRIVE_FOLDER_MAPPINGS?.trim();
  if (!isAbsolute(credentialsPath) || !raw) throw new Error("Drive integration is not configured");
  const invalid = () => new Error("Invalid Drive folder mapping configuration");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw invalid(); }
  if (!Array.isArray(parsed) || !parsed.length || parsed.length > 50) throw invalid();
  const folders: DriveFolderMapping[] = parsed.map((item) => {
    if (!item || typeof item !== "object") throw invalid();
    const { folderId, ownerUserId } = item as Record<string, unknown>;
    if (!validDriveId(folderId) || typeof ownerUserId !== "string" || !/^[A-Za-z0-9_-]{1,150}$/.test(ownerUserId)) {
      throw invalid();
    }
    return { folderId, ownerUserId };
  });
  if (new Set(folders.map((item) => item.folderId)).size !== folders.length) throw invalid();
  return { credentialsPath, folders, maxBytes: maxMB * 1024 * 1024 };
}
