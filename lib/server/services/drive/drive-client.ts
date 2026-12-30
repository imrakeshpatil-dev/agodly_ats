import { readFile } from "node:fs/promises";
import { JWT } from "google-auth-library";
import { validDriveId, type DriveFolderMapping } from "./drive-config";

export interface DriveFile { id: string; name: string; mimeType: string; size?: string; version?: string }
type Fetcher = typeof fetch;
const READ_SCOPE = "https://www.googleapis.com/auth/drive.readonly";

export async function serviceAccountToken(path: string): Promise<string> {
  const raw = await readFile(path, "utf8");
  let data: Record<string, unknown>;
  try { data = JSON.parse(raw); } catch { throw new Error("Invalid Drive service account credentials"); }
  if (data.type !== "service_account" || typeof data.client_email !== "string" || typeof data.private_key !== "string") throw new Error("A dedicated service account credentials file is required");
  const client = new JWT({
    email: data.client_email, key: data.private_key, scopes: [READ_SCOPE],
    transporterOptions: { timeout: 10_000, signal: AbortSignal.timeout(15_000), maxRedirects: 0 }
  });
  const result = await client.getAccessToken();
  if (!result.token) throw new Error("Drive authentication failed");
  return result.token;
}

export class ReadOnlyDriveClient {
  constructor(private readonly getToken: () => Promise<string>, private readonly request: Fetcher = fetch, private readonly deadline = AbortSignal.timeout(90_000)) {}

  async listFolder(mapping: DriveFolderMapping): Promise<DriveFile[]> {
    if (!validDriveId(mapping.folderId)) throw new Error("Invalid Drive folder");
    this.deadline.throwIfAborted();
    const token = await this.getToken();
    // A parent query can return zero rows when access is missing. Verify the
    // mapped object and list permission before treating an empty result as valid.
    const parent = new URL(`https://www.googleapis.com/drive/v3/files/${mapping.folderId}`);
    parent.searchParams.set("fields", "id,mimeType,trashed,capabilities(canListChildren)");
    parent.searchParams.set("supportsAllDrives", "true");
    const folder = await (await this.fetchWithRetry(parent, token)).json();
    if (folder.id !== mapping.folderId || folder.mimeType !== "application/vnd.google-apps.folder" ||
        folder.trashed !== false || folder.capabilities?.canListChildren !== true) {
      throw new Error("Drive upload folder is unavailable");
    }
    const files: DriveFile[] = [];
    const seen = new Set<string>();
    const pages = new Set<string>();
    let pageToken = "";
    for (let page = 0; page < 50; page++) {
      const url = new URL("https://www.googleapis.com/drive/v3/files");
      url.searchParams.set("q", `'${mapping.folderId}' in parents and trashed = false`);
      url.searchParams.set("fields", "nextPageToken,incompleteSearch,files(id,name,mimeType,size,version)");
      url.searchParams.set("pageSize", "100");
      url.searchParams.set("supportsAllDrives", "true");
      url.searchParams.set("includeItemsFromAllDrives", "true");
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const response = await this.fetchWithRetry(url, token);
      const body = await response.json() as { files?: DriveFile[]; nextPageToken?: string; incompleteSearch?: boolean };
      if (body.incompleteSearch) throw new Error("Drive returned an incomplete search");
      if (!Array.isArray(body.files) || body.files.length > 100) throw new Error("Drive returned an invalid response");
      for (const file of body.files) {
        if (!validDriveId(file.id) || typeof file.name !== "string" || !file.name || file.name.length > 1024 ||
            typeof file.mimeType !== "string" || !file.mimeType || file.mimeType.length > 256 ||
            (file.version !== undefined && !/^[0-9]{1,24}$/.test(String(file.version)))) {
          throw new Error("Drive returned invalid file metadata");
        }
        if (!seen.has(file.id)) {
          seen.add(file.id);
          files.push(file);
        } else if (files.find((item) => item.id === file.id)?.version !== file.version) {
          throw new Error("Drive file changed during discovery");
        }
      }
      if (!body.nextPageToken) return files;
      if (typeof body.nextPageToken !== "string" || pages.has(body.nextPageToken)) throw new Error("Drive pagination did not advance");
      pages.add(body.nextPageToken);
      pageToken = body.nextPageToken;
    }
    throw new Error("Drive preview exceeded the page limit");
  }

  // Never expose arbitrary download URLs. Check parent, revision, permissions
  // and declared length before and after the bounded, read-only transfer.
  async readVersion(folder: DriveFolderMapping, file: DriveFile, limit: number) {
    const size = Number(file.size);
    if (!validDriveId(file.id) || !validDriveId(folder.folderId) || !file.version ||
        !Number.isSafeInteger(size) || size <= 0 || size > limit || size > 10 * 1024 * 1024) {
      throw new Error("Invalid file metadata");
    }
    const token = await this.getToken();
    const url = new URL("https://www.googleapis.com/drive/v3/files/" + file.id);
    url.searchParams.set("supportsAllDrives","true");
    const check = async () => {
      const meta = new URL(url);
      meta.searchParams.set("fields","id,name,parents,version,mimeType,size,trashed,capabilities(canDownload)");
      const row = await (await this.fetchWithRetry(meta,token)).json();
      if (row.id !== file.id || row.name !== file.name || row.version !== file.version ||
          row.size !== file.size || row.mimeType !== file.mimeType || row.trashed !== false ||
          row.capabilities?.canDownload !== true || !Array.isArray(row.parents) ||
          row.parents.length !== 1 || row.parents[0] !== folder.folderId) throw Error("Drive file changed or unavailable");
    };
    await check();
    const media = new URL(url);
    media.searchParams.set("alt","media");
    const response = await this.fetchWithRetry(media,token);
    const reader = response.body?.getReader();
    if (!reader) throw Error("Missing Drive content");
    const bytes = Buffer.alloc(size);
    let offset = 0;
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        if (offset + value.length > size) throw Error("Drive file exceeded declared size");
        bytes.set(value,offset);
        offset += value.length;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    if (offset !== size) throw Error("Incomplete Drive content");
    await check();
    return bytes;
  }

  private async fetchWithRetry(url: URL, token: string): Promise<Response> {
    for (let attempt = 0; attempt < 3; attempt++) {
      this.deadline.throwIfAborted();
      const signal = AbortSignal.any([this.deadline, AbortSignal.timeout(10_000)]);
      const response = await this.request(url, {
        method: "GET", headers: { Authorization: `Bearer ${token}` },
        signal, redirect: "error", cache: "no-store"
      }).catch(() => null);
      if (response?.ok) return response;
      await response?.body?.cancel();
      if (response && ![429, 500, 502, 503, 504].includes(response.status)) {
        throw new Error(`Drive request failed (${response.status})`);
      }
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 200 * 2 ** attempt));
    }
    throw new Error("Drive request failed");
  }
}
