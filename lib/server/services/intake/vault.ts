import { mkdir, readFile, link, unlink, writeFile } from "node:fs/promises";
import { resolveRuntimeDataPath } from "../../utils/runtime-data";
import { createHash, randomUUID } from "node:crypto";
import { validDriveId } from "../drive/drive-config";

const checksum = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

export interface Vault {
  allocate(): Promise<string>;
  preserve(id: string, file: string, bytes: Buffer): Promise<void>;
  read(id: string): Promise<Buffer>;
}

// Isolated pilot mirror. One company-side object per immutable document.
// Atomic publication prevents a crash from leaving a truncated original.
function privatePath(id: string) {
  if (!validDriveId(id)) throw new Error("Invalid object reference");
  return resolveRuntimeDataPath("intake-vault/" + id);
}
export const localVault: Vault = {
  async allocate() { return randomUUID(); },
  async read(id) { return readFile(privatePath(id)); },
  async preserve(id, _file, bytes) {
    await mkdir(resolveRuntimeDataPath("intake-vault"), { recursive: true, mode: 0o700 });
    const tmp = privatePath(randomUUID());
    await writeFile(tmp, bytes, { mode: 0o600, flag: "wx", flush: true });
    try { await link(tmp, privatePath(id)); }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err; }
    finally { await unlink(tmp); }
    if (checksum(await this.read(id)) !== checksum(bytes)) throw new Error("Vault verification failed");
  }
};

// Server-only adapter. Keep the read-only discovery account separate. The pilot
// never creates a live token or selects this adapter from a browser request.
export class DriveVault implements Vault {
  constructor(private folder: string, private token: () => Promise<string>, private send: typeof fetch) {
    if (!validDriveId(folder)) throw new Error("Invalid vault folder");
  }
  private async call(url: string, options: RequestInit = {}) {
    return this.send("https://www.googleapis.com/" + url, {
      ...options, redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { ...options.headers, Authorization: "Bearer " + await this.token() }
    });
  }
  async allocate() {
    const response = await this.call("drive/v3/files/generateIds?count=1&space=drive");
    const id = response.ok && (await response.json()).ids?.[0];
    if (!validDriveId(id)) throw new Error("Vault allocation failed");
    return id;
  }
  async preserve(id: string, file: string, bytes: Buffer) {
    if (!validDriveId(id)) throw new Error("Invalid vault object");
    const boundary = randomUUID();
    const ext = file.slice(file.lastIndexOf(".")).toLowerCase();
    const mime = new Map([[".pdf","application/pdf"],[".doc","application/msword"],
      [".docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document"]]).get(ext);
    if (!mime) throw new Error("Unsupported document");
    const meta = { id, parents: [this.folder], name: id + ext, mimeType:mime };
    const payload = Buffer.concat([Buffer.from("--" + boundary + "\r\nContent-Type: application/json\r\n\r\n" +
      JSON.stringify(meta) + "\r\n--" + boundary + "\r\nContent-Type: " + mime + "\r\n\r\n"),
      bytes, Buffer.from("\r\n--" + boundary + "--\r\n")]);
    const result = await this.call("upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true", {
      method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body: new Uint8Array(payload)
    });
    if (!result.ok && result.status !== 409) throw new Error("Vault upload failed");
    const verify = await this.call("drive/v3/files/" + id + "?supportsAllDrives=true&fields=id,parents,trashed,size,sha256Checksum,shared");
    const obj = verify.ok && await verify.json();
    if (obj.id !== id || obj.shared !== false || obj.trashed !== false || !obj.parents?.includes(this.folder) ||
      Number(obj.size) !== bytes.length || obj.sha256Checksum !== checksum(bytes)) throw new Error("Unverified vault copy");
  }
  async read(id: string) {
    if (!validDriveId(id)) throw new Error("Invalid vault object");
    const response = await this.call("drive/v3/files/" + id + "?alt=media&supportsAllDrives=true");
    if (!response.ok) throw new Error("Vault unavailable");
    return Buffer.from(await response.arrayBuffer());
  }
}
