import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import { readDriveConfig } from "../lib/server/services/drive/drive-config";
import { ReadOnlyDriveClient } from "../lib/server/services/drive/drive-client";
import { classifyDriveFile, previewDriveFolders } from "../lib/server/services/drive/drive-preview";
import { driveLedgerKey } from "../lib/server/services/drive/drive-ledger";
import { previewDriveIngestion } from "../lib/server/controllers/drive-preview.controller";

const parent = () => Response.json({
  id: "folder_1", mimeType: "application/vnd.google-apps.folder", trashed: false, capabilities: { canListChildren: true }
});
const file = { id: "file-1", name: "synthetic.pdf", mimeType: "application/pdf", size: "42" };

test("Drive folder mappings require unique folders and explicit owners", () => {
  const env = { GOOGLE_DRIVE_DISCOVERY_ENABLED: "true", AGODLY_DRIVE_CREDENTIALS_PATH: "/secure/key.json", AGODLY_DRIVE_FOLDER_MAPPINGS: JSON.stringify([{ folderId: "folder_1", ownerUserId: "usr-1" }]) };
  assert.equal(readDriveConfig(env).folders[0].ownerUserId, "usr-1");
  assert.throws(() => readDriveConfig({ ...env, AGODLY_DRIVE_FOLDER_MAPPINGS: JSON.stringify([{ folderId: "folder_1", ownerUserId: "a" }, { folderId: "folder_1", ownerUserId: "b" }]) }));
  assert.throws(() => readDriveConfig({ ...env, AGODLY_DRIVE_FOLDER_MAPPINGS: JSON.stringify([{ folderId: "evil' or trashed=false", ownerUserId: "a" }]) }));
});

test("Drive discovery reads all pages with no writes and attributes the configured owner", async () => {
  const requests: URL[] = [];
  const mock: typeof fetch = async (input, init) => {
    assert.equal(init?.method, "GET");
    const url = new URL(String(input));
    if (url.pathname.endsWith("/folder_1")) return parent();
    requests.push(url);
    return Response.json(requests.length === 1 ? { files: [file], nextPageToken: "page-2" } : { files: [{ ...file, id: "file-2" }] });
  };
  const client = new ReadOnlyDriveClient(async () => "fake-token", mock);
  const result = await previewDriveFolders([{ folderId: "folder_1", ownerUserId: "usr-1" }], (folder) => client.listFolder(folder));
  assert.equal(result[0].ownerUserId, "usr-1");
  assert.equal(result[0].files.length, 2);
  assert.equal(requests[1].searchParams.get("pageToken"), "page-2");
  assert.equal(requests[0].searchParams.get("q"), "'folder_1' in parents and trashed = false");
});

test("unsupported, legacy and oversized formats are flagged for review", () => {
  assert.equal(classifyDriveFile({ ...file, name: "legacy.doc", mimeType: "application/msword" }), "review");
  assert.equal(classifyDriveFile({ ...file, size: "10485761" }), "review");
  assert.equal(classifyDriveFile({ ...file, name: "bad.exe" }), "unsupported");
  assert.equal(classifyDriveFile({ ...file, size: undefined }), "review");
});

test("Drive preview is denied to Admin and recruiter before accessing config", async () => {
  for (const role of ["Admin", "Recruiter", "TA Manager"]) {
    await assert.rejects(previewDriveIngestion({ authUser: { role } } as unknown as Request, {} as Response), (error: { statusCode?: number }) => error.statusCode === 403);
  }
});

test("Drive discovery fails closed on incomplete search or access denial", async () => {
  let calls = 0;
  const denied = new ReadOnlyDriveClient(async () => "fake", async () => { calls++; return new Response(null, { status: 403 }); });
  await assert.rejects(denied.listFolder({ folderId: "folder_1", ownerUserId: "u" }));
  assert.equal(calls, 1);
  const incomplete = new ReadOnlyDriveClient(async () => "fake", async (url) => String(url).includes("/folder_1?") ? parent() : Response.json({ files: [], incompleteSearch: true }));
  await assert.rejects(incomplete.listFolder({ folderId: "folder_1", ownerUserId: "u" }), /incomplete/);
});

test("ledger keys separate file versions without exposing file identifiers", () => {
  const key = driveLedgerKey("secret-file-id", "1");
  assert.equal(key.includes("secret-file-id"), false);
  assert.notEqual(key, driveLedgerKey("secret-file-id", "2"));
  assert.throws(() => driveLedgerKey("secret-file-id", ""));
});

test("discovery defaults to off and rejects unsafe flags and unbounded sizes", () => {
  const env = {
    AGODLY_DRIVE_CREDENTIALS_PATH: "/secure/key.json",
    AGODLY_DRIVE_FOLDER_MAPPINGS: JSON.stringify([{ folderId: "folder_1", ownerUserId: "owner" }])
  };
  assert.throws(() => readDriveConfig(env), /disabled/);
  for (const override of [{ GOOGLE_DRIVE_READ_ONLY: "false" }, { GOOGLE_DRIVE_INGESTION_ENABLED: "true" },
    { AI_EMAIL_SENDING_ENABLED: "true" }, { CV_INGESTION_MAX_FILE_SIZE_MB: "11" }]) {
    assert.throws(() => readDriveConfig({ ...env, GOOGLE_DRIVE_DISCOVERY_ENABLED: "true", ...override }));
  }
});

test("Drive retries transient errors, stops on repeated pages and rejects ambiguous ownership", async () => {
  const mapping = { folderId: "folder_1", ownerUserId: "first" };
  let calls = 0;
  const client = new ReadOnlyDriveClient(async () => "mock", async () => {
    calls++;
    if (calls === 1) return new Response(null, { status: 503 });
    return calls === 2 ? parent() : Response.json({ files: [file, file] });
  });
  assert.equal((await client.listFolder(mapping)).length, 1);
  assert.equal(calls, 3);
  const loop = new ReadOnlyDriveClient(async () => "mock", async (url) => String(url).includes("/folder_1?") ? parent() : Response.json({ files: [], nextPageToken: "same" }));
  await assert.rejects(loop.listFolder(mapping), /pagination/);
  await assert.rejects(previewDriveFolders([mapping, { folderId: "folder_2", ownerUserId: "second" }], async () => [file]), /Conflicting/);
  await assert.rejects(client.listFolder({ ...mapping, folderId: "bad' query" }), /Invalid/);
  assert.equal(calls, 3);
});

test("active executive and recruiter directory checks reject stale roles and invalid mappings", async () => {
  const { verifyDriveAccess } = await import("../lib/server/controllers/drive-preview.controller");
  const user = { id: "chief", status: "Active", email: "chief@example.test", role: "CEO" as const, name: "Chief" };
  const owner = { id: "recruiter", role: "Recruiter", status: "Active" };
  const mappings = [{ folderId: "folder_1", ownerUserId: owner.id }];
  verifyDriveAccess(user, [user, owner], mappings);
  for (const changed of [{ status: undefined }, { role: "Admin" }, { status: "Inactive" }, { email: "other@example.test" }]) {
    assert.throws(() => verifyDriveAccess(user, [{ ...user, ...changed }, owner], mappings), /executive/);
  }
  for (const changed of [{ status: undefined }, { role: "Viewer" }, { status: "Archived" }, { role: "CEO" }]) {
    assert.throws(() => verifyDriveAccess(user, [user, { ...owner, ...changed }], mappings), /ownership/);
  }
  assert.throws(() => verifyDriveAccess(user, [user, owner, owner], mappings), /ownership/);
});

test("missing listing permission never looks like an empty upload folder", async () => {
  const client = new ReadOnlyDriveClient(async () => "fake", async () =>
    Response.json({ id: "folder_1", mimeType: "application/vnd.google-apps.folder",
      trashed: false, capabilities: { canListChildren: false } }));
  await assert.rejects(client.listFolder({ folderId: "folder_1", ownerUserId: "owner" }), /unavailable/);
});

test("dashboard escapes Drive metadata and offers sync only for new versions", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const source = await readFile("app.js", "utf8");
  const functions = ["renderDrivePreviewPanel", "escapeHtml", "findById"].map((name) => {
    const start = source.indexOf(`function ${name}(`);
    return source.slice(start, source.indexOf("\nfunction ", start + 1));
  }).join("\n");
  const item = { name: "<img src=x>.pdf", tracking: "New version", eligibility: "supported" };
  const context = { state: { users: [{ id: "r", name: "R & T" }] },
    ui: { drivePreview: { previewId: "test", folders: [{ ownerUserId: "r", files: [item] }] } } };
  const render = () => runInNewContext(functions + "\nrenderDrivePreviewPanel()", context);
  assert.match(render(), /&lt;img src=x&gt;\.pdf/);
  assert.match(render(), /R &amp; T/);
  assert.match(render(), /Sync file list/);
  item.tracking = "Already recorded";
  assert.doesNotMatch(render(), /Sync file list/);
  assert.match(source, /ui\.driveDiscoveryEnabled && canViewFinance && !isEnvironmentManagedUser\(auth.user\)/);
});
