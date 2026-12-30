import type { DriveFolderMapping } from "./drive-config";
import type { DriveFile } from "./drive-client";

const types = new Map([
  ["application/pdf", "pdf"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"],
  ["application/msword", "doc"]
]);

export function classifyDriveFile(file: DriveFile, maxBytes = 10 * 1024 * 1024): "supported" | "review" | "unsupported" {
  const type = types.get(file.mimeType);
  if (!type || !file.name.toLowerCase().endsWith(`.${type}`)) return "unsupported";
  const size = Number(file.size);
  if (!file.size || !Number.isSafeInteger(size) || size <= 0 || size > maxBytes || type === "doc") return "review";
  return "supported";
}

export async function previewDriveFolders(
  folders: DriveFolderMapping[], list: (folder: DriveFolderMapping) => Promise<DriveFile[]>, maxBytes?: number
) {
  const result = [];
  const seen = new Set<string>();
  for (const folder of folders) {
    const files = await list(folder);
    if (seen.size + files.length > 5000) throw new Error("Drive discovery exceeded the file limit");
    result.push({
      ownerUserId: folder.ownerUserId,
      files: files.map((file) => {
        if (seen.has(file.id)) throw new Error("Conflicting Drive folder ownership");
        seen.add(file.id);
        const eligibility = classifyDriveFile(file, maxBytes);
        return {
          id: file.id, name: file.name, version: file.version || null,
          eligibility: !file.version && eligibility === "supported" ? "review" as const : eligibility
        };
      })
    });
  }
  return result;
}

export type DrivePreview = Awaited<ReturnType<typeof previewDriveFolders>>;
