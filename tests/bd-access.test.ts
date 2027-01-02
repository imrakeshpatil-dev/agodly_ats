import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

test("BD sessions are isolated from every protected ATS API", async t => {
  const root = await mkdtemp(path.join(tmpdir(), "ats-bd-access-"));
  Object.assign(process.env, {
    DATABASE_URL: "file:" + path.join(root, "test.sqlite"), AGODLY_DATA_DIR: root,
    AUTH_TOKEN_SECRET: randomBytes(40).toString("hex"), ADMIN_PASSWORD: "", AI_PROVIDER: "disabled"
  });
  const network = t.mock.method(globalThis, "fetch", async () => { throw Error("Unexpected external request"); });
  const { prisma } = await import("../lib/server/services/prisma.service");
  t.after(async () => {
    await prisma.$disconnect();
    await rm(root, { recursive: true, force: true });
  });
  const db = new Database(path.join(root, "test.sqlite"));
  try {
    const migrations = await readdir("prisma/migrations", { withFileTypes: true });
    for (const entry of migrations.filter(entry => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
      db.exec(await readFile(path.join("prisma/migrations", entry.name, "migration.sql"), "utf8"));
    }
  } finally {
    db.close();
  }
  const { hashPassword } = await import("../lib/server/utils/password");
  const { authenticateRequest } = await import("../lib/server/http");
  const { GET: bd } = await import("../app/api/bd/route");
  const { GET: jobs } = await import("../app/api/jobs/route");
  const { GET: live } = await import("../app/api/jobs/live/route");
  const { canSyncAppState, scopeAppStatePayloadForRole } = await import("../lib/server/services/app-state-access.service");
  const { POST: login } = await import("../app/api/auth/login/route");
  const { GET: me } = await import("../app/api/auth/me/route");
  const { POST: changePassword } = await import("../app/api/auth/password/route");
  const { POST: logout } = await import("../app/api/auth/logout/route");
  const { GET: bootstrap } = await import("../app/api/bootstrap/route");
  const secret = "synthetic-password";
  const passwordHash = hashPassword(secret);
  const [executive, manager, recruiter] = [
    { id: "executive", role: "BD Executive" },
    { id: "manager", role: "BD Manager" },
    { id: "recruiter", role: "Recruiter" }
  ].map(row => ({ ...row, email: row.id + "@agodly.com", status: "Active", passwordHash }));
  const save = async () => prisma.runtimeState.upsert({
    where: { key: "app-state" },
    create: { key: "app-state", value: { users: [recruiter, executive, manager] } },
    update: { value: { users: [recruiter, executive, manager] } }
  });
  await save();
  const request = (endpoint: string, token = "", method = "GET", body?: object) =>
    new Request("http://localhost/api/" + endpoint, {
      method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: body && JSON.stringify(body)
    });
  const attempt = (email: string, password = secret) => login(request("auth/login", "", "POST", { email, password }));
  const signIn = async (user: typeof executive, password = secret): Promise<string> => {
    const response = await attempt(user.email, password);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.user.role, user.role);
    assert.equal(payload.user.passwordHash, undefined);
    return payload.token;
  };
  const tokens = await Promise.all([executive, manager].map(user => signIn(user)));

  await t.test("only explicit BD and self-service actions accept these roles", async () => {
    for (const token of tokens) {
      const session = await authenticateRequest(request("bd", token), { allowBD: true });
      assert.ok(session);
      assert.equal((await bd(request("bd", token))).status, 200);
      assert.equal(canSyncAppState(session.user.role), false);
      assert.deepEqual(scopeAppStatePayloadForRole({ jobs: [{ id: "job" }] }, session.user.role), {});
      const profile = await me(request("auth/me", token));
      assert.equal(profile.status, 200);
      assert.deepEqual((await profile.json()).user, session.user);
      // The handler's policy is authoritative, even if invoked with another path.
      assert.equal((await bootstrap(request("bd", token))).status, 403);
    }
    const recruiterToken = await signIn(recruiter);
    assert.equal((await jobs(request("jobs", recruiterToken))).status, 200);
    assert.equal((await bd(request("bd", recruiterToken))).status, 403);
    assert.equal((await bd(request("bd"))).status, 401);
    assert.equal((await me(request("auth/me"))).status, 401);
  });

  await t.test("all ATS handlers deny both roles before consuming request bodies", async () => {
    const exceptions = new Set(["auth/login", "auth/logout", "auth/me", "auth/password", "bd"]);
    const checked = new Set<string>();
    for (const file of await readdir("app/api", { recursive: true })) {
      if (!file.endsWith("/route.ts")) continue;
      const endpoint = path.dirname(file);
      if (exceptions.has(endpoint)) continue;
      const route = await import(path.resolve("app/api", file));
      for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        if (!route[method]) continue;
        for (const token of tokens) {
          const req = request(endpoint.replace("[id]", "test-id"), token, method, method === "GET" ? undefined : {});
          const response = await route[method](req, { params: Promise.resolve({ id: "test-id" }) });
          assert.equal(response.status, 403, method + " " + endpoint);
          assert.equal(req.bodyUsed, false);
        }
        checked.add(method + " " + endpoint);
      }
    }
    for (const route of ["GET bootstrap", "POST bootstrap/sync", "GET jobs/live", "GET candidates/[id]/resume", "POST ai/chat"]) {
      assert.ok(checked.has(route), route);
    }
  });

  await t.test("self-service password and logout cannot affect another user", async () => {
    const token = tokens[0];
    const password = "changed-synthetic-password";
    const change = (target: object) => changePassword(request("auth/password", token, "POST", { ...target, newPassword: password }));
    for (const target of [
      { userId: recruiter.id }, { email: recruiter.email },
      { userId: recruiter.id, email: executive.email }, { userId: executive.id, email: recruiter.email }
    ]) assert.equal((await change(target)).status, 403);
    assert.equal((await change({})).status, 200);
    assert.equal((await attempt(executive.email)).status, 401);
    await signIn(executive, password);
    await signIn(recruiter);
    assert.equal((await logout(request("auth/logout", token, "POST"))).status, 200);
    assert.equal((await me(request("auth/me", token))).status, 401);
    assert.equal((await me(request("auth/me", tokens[1]))).status, 200);
  });

  await t.test("stored role changes and deactivation invalidate existing sessions across workers", async () => {
    const recruiterToken = await signIn(recruiter);
    const stream = await live(request("jobs/live", recruiterToken));
    assert.equal(stream.status, 200);
    const reader = stream.body!.getReader();
    try {
      assert.match(new TextDecoder().decode((await reader.read()).value), /event: requirements/);
      recruiter.role = "BD Executive";
      manager.role = "Recruiter";
      await save();
      assert.match(new TextDecoder().decode((await reader.read()).value), /event: access\ndata: revoked/);
      assert.equal((await reader.read()).done, true);
    } finally {
      await reader.cancel();
    }
    for (const token of [recruiterToken, tokens[1]]) {
      assert.equal((await bootstrap(request("bootstrap", token))).status, 401);
      assert.equal(await authenticateRequest(request("bd", token), { allowBD: true }), null);
    }
    const token = await signIn(recruiter);
    assert.equal((await bootstrap(request("bootstrap", token))).status, 403);
    recruiter.role = "BD Manager";
    await save();
    assert.equal((await me(request("auth/me", token))).status, 401);
    const promoted = await signIn(recruiter);
    const password = "another-synthetic-password";
    assert.equal((await changePassword(request("auth/password", promoted, "POST", {
      userId: recruiter.id, email: recruiter.email, newPassword: password
    }))).status, 200);
    await signIn(recruiter, password);
    recruiter.status = "Inactive";
    await save();
    assert.equal(await authenticateRequest(request("bd", promoted), { allowBD: true }), null);
    assert.equal((await attempt(recruiter.email)).status, 401);
    recruiter.status = "Active";
    await save();
    assert.equal((await me(request("auth/me", promoted))).status, 401);
    await signIn(recruiter);
  });
  assert.equal(network.mock.callCount(), 0);
});
