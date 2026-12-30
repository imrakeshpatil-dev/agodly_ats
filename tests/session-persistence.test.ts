import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

test("independent sign-outs persist and missing session storage fails closed", async t => {
  const root = await mkdtemp(path.join(tmpdir(), "ats-sessions-"));
  const url = "file:" + path.join(root, "mock.sqlite");
  const email = "demo@example.test";
  const password = randomBytes(24).toString("hex");
  Object.assign(process.env, { AGODLY_DATA_DIR:root, DATABASE_URL:url, AI_PROVIDER:"disabled",
    AUTH_TOKEN_SECRET:randomBytes(40).toString("hex"), ADMIN_EMAIL:email, ADMIN_PASSWORD:password });
  const { prisma } = await import("../lib/server/services/prisma.service");
  const { authService } = await import("../lib/server/services/auth.service");
  const { GET } = await import("../app/api/auth/me/route");
  const { POST } = await import("../app/api/auth/logout/route");
  t.after(async () => { await prisma.$disconnect(); await rm(root, {recursive:true,force:true}); });
  const ddl = (await readFile("prisma/migrations/0_init/migration.sql","utf8")).match(/CREATE TABLE "RuntimeState" [^;]*;/)?.[0];
  assert.ok(ddl);
  await prisma.$executeRawUnsafe(ddl);
  const signIn = async () => (await authService.login(email, password))!.token;
  const request = (token:string, method = "GET") => new Request("http://localhost/api/auth/me", {
    method, headers:{ Authorization:"Bearer " + token }
  });
  const [a,b,c] = await Promise.all([signIn(),signIn(),signIn()]);
  await Promise.all([authService.logout(a),authService.logout(b)]);
  await prisma.$disconnect();
  assert.equal((await GET(request(a))).status,401);
  assert.equal((await GET(request(b))).status,401);
  assert.equal((await GET(request(c))).status,200);
  const grants = await prisma.runtimeState.findMany();
  assert.equal(grants.length,1);
  assert.ok(!JSON.stringify(grants).includes(c));
  await prisma.$executeRawUnsafe('ALTER TABLE "RuntimeState" RENAME TO "Offline"');
  assert.equal((await GET(request(c))).status,503);
  assert.equal((await POST(request(c,"POST"))).status,503);
  await assert.rejects(signIn(), /temporarily unavailable/);
  await prisma.$executeRawUnsafe('ALTER TABLE "Offline" RENAME TO "RuntimeState"');
  await prisma.runtimeState.updateMany({data:{updatedAt:new Date(0)}});
  await signIn();
  assert.equal((await GET(request(c))).status,401);
});
