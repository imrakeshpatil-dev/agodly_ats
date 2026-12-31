import { readFile, lstat } from "node:fs/promises";
import path from "node:path";
import { OAuth2Client } from "google-auth-library";
import { DriveVault } from "../intake/vault";
import { validDriveId } from "./drive-config";

export const driveScope = "https://www.googleapis.com/auth/drive.file";
export type DriveGrant = { folderId:string; clientId:string; clientSecret:string; refreshToken:string };
export function mirrorEnabled() {
  return process.env.AGODLY_CV_DRIVE_ENABLED === "true" && process.env.AGODLY_MOCK_INGESTION !== "true";
}
export function targetFolder() {
  const id = process.env.AGODLY_CV_DRIVE_FOLDER_ID;
  if (!validDriveId(id)) throw Error("Configure the private CV folder");
  return id;
}
export async function readGrant() {
  const file = process.env.AGODLY_CV_DRIVE_GRANT_PATH || "";
  if (!path.isAbsolute(file) || !path.relative(process.cwd(),file).startsWith(".."+path.sep)) throw Error("Use a private grant outside the app");
  const info = await lstat(file);
  if (!info.isFile() || (info.mode & 0o077) || info.size > 32768) throw Error("Check private grant permissions");
  const grant: DriveGrant = JSON.parse(await readFile(file,"utf8"));
  if (grant.folderId !== targetFolder() || !grant.clientId?.endsWith(".apps.googleusercontent.com") ||
      !grant.clientSecret || !grant.refreshToken) throw Error("Check repository grant");
  return grant;
}

export async function verifyPrivateFolder(folder:string, token:string, send:typeof fetch) {
  if (!validDriveId(folder)) throw Error("Invalid Drive folder");
  const url = "https://www.googleapis.com/drive/v3/files/" + folder +
    "?fields=id,mimeType,trashed,shared,ownedByMe,capabilities(canAddChildren)";
  const response = await send(url,{headers:{Authorization:"Bearer "+token},cache:"no-store",
    redirect:"error",signal:AbortSignal.timeout(15000)});
  const item = response.ok && await response.json();
  if (item.id !== folder || item.mimeType !== "application/vnd.google-apps.folder" || item.trashed !== false ||
      item.shared !== false || item.ownedByMe !== true || item.capabilities?.canAddChildren !== true) {
    throw Error("The authorised folder must be private, writable and owned by the connected account");
  }
}

export async function connectDrive() {
  if (!mirrorEnabled()) throw Error("Drive backup disabled");
  const grant = await readGrant();
  const auth = new OAuth2Client({ clientId:grant.clientId,clientSecret:grant.clientSecret,
    transporterOptions:{ timeout:15000, maxRedirects:0 } });
  auth.setCredentials({ refresh_token:grant.refreshToken });
  const access = async () => {
    const {token} = await auth.getAccessToken();
    if (!token) throw Error("Reconnect Drive");
    return token;
  };
  const vault = new DriveVault(grant.folderId,access,fetch);
  return {
    allocate: () => vault.allocate(),
    async preserve(id:string,file:string,bytes:Buffer) {
      await verifyPrivateFolder(grant.folderId,await access(),fetch);
      await vault.preserve(id,file,bytes);
    },
    read: (id:string) => vault.read(id)
  };
}
