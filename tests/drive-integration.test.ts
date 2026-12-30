import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { JWT } from "google-auth-library";
import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { claimDriveVersion, driveLedgerKey } from "../lib/server/services/drive/drive-ledger";

test("signed ATS session → mock Drive → private preview → version ledger survives a fresh SQLite connection", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "ats-drive-test-"));
  const url = "file:" + path.join(root, "mock.sqlite");
  const keyPath = path.join(root, "synthetic.json");
  const owner = { id: "test-owner", role: "Recruiter", status: "Active" };
  const actor = { id: "test-actor", status: "Active", role: "Managing Director", name: "Test Executive", email: "test-exec@agodly.com" };
  const mappings = [{ folderId: "synthetic_folder", ownerUserId: owner.id }];
  // Node's test runner isolates this file. Set paths before importing ATS singletons.
  Object.assign(process.env, {
    DATABASE_URL: url, AGODLY_DATA_DIR: root, AI_PROVIDER: "disabled", GOOGLE_DRIVE_DISCOVERY_ENABLED: "true",
    GOOGLE_DRIVE_READ_ONLY: "true", GOOGLE_DRIVE_INGESTION_ENABLED: "false", AI_EMAIL_SENDING_ENABLED: "false",
    AGODLY_DRIVE_CREDENTIALS_PATH: keyPath, AGODLY_DRIVE_FOLDER_MAPPINGS: JSON.stringify(mappings),
    AUTH_TOKEN_SECRET: "synthetic-unit-test-only-signing-secret", ADMIN_PASSWORD: ""
  });
  await writeFile(keyPath, JSON.stringify({ type: "service_account", client_email: "test@example.test", private_key: "mock" }));
  const { prisma } = await import("../lib/server/services/prisma.service");
  const { env } = await import("../lib/server/config/env");
  assert.equal(env.databaseUrl, url);
  t.after(async () => { await prisma.$disconnect(); await rm(root, { recursive: true, force: true }); });
  const ddl = await readFile("prisma/migrations/0_init/migration.sql", "utf8");
  const statement = ddl.match(/CREATE TABLE "RuntimeState" [^;]*;/)?.[0];
  assert.ok(statement);
  await prisma.$executeRawUnsafe(statement);
  const { hashPassword } = await import("../lib/server/utils/password");
  const { authService } = await import("../lib/server/services/auth.service");
  const { GET, POST } = await import("../app/api/agents/drive/preview/route");
  await prisma.runtimeState.create({ data: { key: "app-state", value: {
    users: [{ ...actor, passwordHash: hashPassword("mock-login") }, owner]
  } } });
  const session = await authService.login(actor.email, "mock-login");
  assert.ok(session);
  const baseline = await prisma.runtimeState.count();
  assert.equal(baseline, 2); // directory and one durable session grant
  const endpoint = "http://localhost/api/agents/drive/preview";
  const headers = { Authorization: "Bearer " + session.token, "Content-Type": "application/json" };
  const preview = () => GET(new Request(endpoint, { headers }));
  const sync = (previewId: string) => POST(new Request(endpoint, { method: "POST", headers, body: JSON.stringify({ previewId }) }));
  assert.equal((await GET(new Request(endpoint))).status, 401);
  assert.equal((await sync("")).status, 400);
  let version = "1";
  let requests = 0;
  t.mock.method(JWT.prototype, "getAccessToken", async function (this: JWT) {
    assert.deepEqual(this.scopes, ["https://www.googleapis.com/auth/drive.readonly"]);
    return { token: "test-token" };
  });
  t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    requests++;
    assert.equal(input.origin, "https://www.googleapis.com");
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer test-token");
    if (input.pathname === "/drive/v3/files/synthetic_folder") {
      return Response.json({ id: "synthetic_folder", mimeType: "application/vnd.google-apps.folder",
        trashed: false, capabilities: { canListChildren: true } });
    }
    assert.equal(input.pathname, "/drive/v3/files");
    return Response.json({ files: [
      { id: "synthetic_cv", name: "sample.pdf", version, mimeType: "application/pdf", size: "321" },
      { id: "legacy_cv", name: "legacy.doc", version: "1", mimeType: "application/msword", size: "1200" },
      { id: "unknown_cv", name: "unknown.pdf", mimeType: "application/pdf", size: "5" }
    ] });
  });
  const first = await preview();
  assert.equal(first.status, 200);
  assert.match(first.headers.get("Cache-Control") || "", /no-store/);
  const body = await first.json();
  assert.equal(body.folders[0].ownerUserId, owner.id);
  assert.equal(body.folders[0].files[2].tracking, "Version missing");
  assert.doesNotMatch(JSON.stringify(body), /synthetic_cv|synthetic_folder|test-token/);
  assert.equal(await prisma.runtimeState.count(), baseline);
  version = "2";
  assert.equal((await sync(body.previewId)).status, 409);
  assert.equal(await prisma.runtimeState.count(), baseline);
  const current = await (await preview()).json();
  assert.equal((await (await sync(current.previewId)).json()).added, 2);
  assert.equal((await (await sync(current.previewId)).json()).added, 0);
  assert.equal(requests, 10);
  const rows = await prisma.runtimeState.findMany({ where: { key: { startsWith: "drive-" } } });
  assert.doesNotMatch(JSON.stringify(rows), /sample.pdf|legacy.doc|synthetic_cv|synthetic_folder|test-token/);
  assert.equal(await prisma.runtimeState.count({ where: { key: "candidate-store" } }), 0);
  assert.equal(await claimDriveVersion(prisma, "legacy_cv", "1", owner.id), false);
  assert.equal(await claimDriveVersion(prisma, "synthetic_cv", version, "different-owner"), false);
  const claims = await Promise.all([1, 2].map(() => claimDriveVersion(prisma, "synthetic_cv", version, owner.id)));
  assert.equal(claims.filter(Boolean).length, 1);
  await prisma.$disconnect();
  const reopened = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  try {
    assert.equal(await claimDriveVersion(reopened, "synthetic_cv", version, owner.id), false);
    const row = await reopened.runtimeState.findUniqueOrThrow({ where: { key: driveLedgerKey("synthetic_cv", version) } });
    assert.equal((row.value as { status: string }).status, "CLAIMED");
  } finally {
    await reopened.$disconnect();
  }
});
