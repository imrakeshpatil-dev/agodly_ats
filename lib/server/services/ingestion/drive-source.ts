import { ReadOnlyDriveClient, type DriveFile } from "../drive/drive-client";
import { classifyDriveFile, previewDriveFolders } from "../drive/drive-preview";
import { mockFolders, mockInbox, type InboxFile, type InboxSource } from "./mock-source";
import { AppError } from "../../middleware/error.middleware";

const changed = () => new AppError("Source changed or access was lost. Preview the inbox again.", 409);

// Test transport is mandatory. No production token, credentials, OAuth or network fallback.
export function offlineDriveSource(request: typeof fetch, provenance: (id: string) =>
  Pick<InboxFile,"uploadedByUserId" | "uploadedAt">, maxBytes = 10 * 1024 * 1024): InboxSource {
  return async target => {
    const client = new ReadOnlyDriveClient(async () => "synthetic-only", request);
    const listed = new Map<string,DriveFile>();
    const folders = await previewDriveFolders(mockFolders, async folder => {
      const files = await client.listFolder(folder);
      for (const file of files) listed.set(file.id, file);
      return files;
    }, maxBytes);
    if (listed.size > 50) throw new AppError("Review at most 50 files per batch.", 409);
    const result: InboxFile[] = [];
    let total = 0;
    for (const folder of folders) {
      const mapping = mockFolders.find(m => m.ownerUserId === folder.ownerUserId)!;
      for (const entry of folder.files) {
        if (target && target !== entry.id) continue;
        if (!entry.version) throw changed();
        const file = listed.get(entry.id)!;
        let bytes = Buffer.alloc(0);
        if (classifyDriveFile(file, maxBytes) === "supported") {
          total += Number(file.size);
          if (total > 32 * 1024 * 1024) throw new AppError("Batch exceeds 32 MB. Split the upload.", 409);
          bytes = await client.readVersion(mapping, file, maxBytes);
        }
        result.push({ ...file, ...provenance(file.id), folderId: mapping.folderId, version:entry.version, bytes });
      }
    }
    return result;
  };
}

// Simulate the read-only REST boundary, including a post-download metadata check.
// An uploader comes from separate source evidence, never from the folder owner.
export function fixtureTransport(files: InboxFile[]): typeof fetch {
  return async (input, init) => {
    const url = new URL(String(input));
    if (url.origin !== "https://www.googleapis.com" || init?.method !== "GET" ||
        new Headers(init.headers).get("Authorization") !== "Bearer synthetic-only") throw changed();
    const id = url.pathname.split("/").pop();
    if (id === "files") {
      const folderId = url.searchParams.get("q")?.split("'")[1];
      return Response.json({files: files.filter(f => f.folderId === folderId).map(f =>
        ({id:f.id, name:f.name, mimeType:f.mimeType, size:f.size, version:f.version}))});
    }
    if (mockFolders.some(f => f.folderId === id)) return Response.json({id, trashed:false,
      mimeType:"application/vnd.google-apps.folder", capabilities:{canListChildren:true}});
    const f = files.find(item => item.id === id);
    if (!f) return new Response(null,{status:404});
    if (url.searchParams.get("alt") === "media") return new Response(new Uint8Array(f.bytes));
    return Response.json({id, parents:[f.folderId], name:f.name, version:f.version,
      mimeType:f.mimeType, size:f.size, trashed:false, capabilities:{canDownload:true}});
  };
}

export const stagedInbox: InboxSource = async target => {
  const files = await mockInbox();
  const limit = Number(process.env.CV_INGESTION_MAX_FILE_SIZE_MB ?? 10);
  if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw changed();
  return offlineDriveSource(fixtureTransport(files), id => {
    const f = files.find(f => f.id === id);
    if (!f) throw changed();
    return { uploadedByUserId:f.uploadedByUserId, uploadedAt:f.uploadedAt };
  }, limit * 1024 * 1024)(target);
};
