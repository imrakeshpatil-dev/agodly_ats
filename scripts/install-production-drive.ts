// Called by the production deploy only after its code and database checks.
import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { OAuth2Client } from "google-auth-library";
import { type DriveGrant, verifyPrivateFolder } from "../lib/server/services/drive/personal-vault";
import { validDriveId } from "../lib/server/services/drive/drive-config";

async function install() {
  const raw = process.env.ATS_CV_DRIVE_PRODUCTION_GRANT;
  delete process.env.ATS_CV_DRIVE_PRODUCTION_GRANT;
  if (!raw || raw.length > 32768) throw new Error("Missing Drive grant");
  const grant = JSON.parse(raw) as DriveGrant;
  if (!validDriveId(grant.folderId) || !grant.clientId?.endsWith(".apps.googleusercontent.com") ||
      !grant.clientSecret || !grant.refreshToken) throw new Error("Invalid Drive grant");
  const auth = new OAuth2Client({
    clientId: grant.clientId, clientSecret: grant.clientSecret,
    transporterOptions: { timeout: 15000, maxRedirects: 0 }
  });
  auth.setCredentials({ refresh_token: grant.refreshToken });
  const { token } = await auth.getAccessToken();
  if (!token) throw new Error("Missing access token");
  await verifyPrivateFolder(grant.folderId, token, fetch);
  console.log("CV_DRIVE_REFRESH_AND_FOLDER_VERIFIED");

  const privateDir = path.join(homedir(), ".config", "agodly-ats");
  await mkdir(privateDir, { recursive: true, mode: 0o700 });
  const info = await lstat(privateDir);
  if (!info.isDirectory() || (info.mode & 0o077)) throw new Error("Drive grant directory must be private");
  const grantPath = path.join(privateDir, "cv-drive-grant.json");
  if (!path.relative(process.cwd(), grantPath).startsWith(".." + path.sep) || /[\r\n'\\]/.test(grantPath)) {
    throw new Error("Invalid private grant path");
  }
  const configPath = path.resolve(".env");
  const existing = await readFile(configPath, "utf8");
  const changes: Record<string, string> = {
    AGODLY_CV_DRIVE_ENABLED: "true",
    AGODLY_CV_DRIVE_FOLDER_ID: grant.folderId,
    AGODLY_CV_DRIVE_GRANT_PATH: grantPath
  };
  const lines = existing.split(/\r?\n/)
    .filter(line => !Object.hasOwn(changes, line.match(/^\s*(?:export\s+)?(\w+)\s*=/)?.[1] ?? ""));
  for (const [key, value] of Object.entries(changes)) lines.push(key + "='" + value + "'");
  const id = randomUUID();
  const stagedGrant = path.join(privateDir, ".grant-" + id);
  const stagedConfig = configPath + ".drive-" + id;
  try {
    await writeFile(stagedGrant, JSON.stringify(grant), { flag: "wx", mode: 0o600 });
    await writeFile(stagedConfig, lines.join("\n") + "\n", { flag: "wx", mode: 0o600 });
    await rename(stagedGrant, grantPath);
    await rename(stagedConfig, configPath);
  } finally {
    await rm(stagedGrant, { force: true });
    await rm(stagedConfig, { force: true });
  }
  console.log("CV_DRIVE_ACTIVATION_CONFIGURED");
}

install().catch(() => {
  console.error("CV Drive activation failed. The grant must refresh and verify its private folder before activation.");
  process.exitCode = 1;
});
