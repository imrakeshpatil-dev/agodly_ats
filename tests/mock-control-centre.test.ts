import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import type { AuthUser } from "../lib/server/services/auth.service";

test("Phase E executive control centre", async t => {
  const root = await mkdtemp(path.join(tmpdir(), "mock-centre-test-"));
  const url = "file:" + path.join(root, "mock-ingestion.sqlite");
  Object.assign(process.env, {
    DATABASE_URL: url, AGODLY_DATA_DIR: root, AGODLY_MOCK_INGESTION: "true", AI_PROVIDER: "disabled",
    GOOGLE_DRIVE_DISCOVERY_ENABLED: "false", GOOGLE_DRIVE_INGESTION_ENABLED: "false", AI_EMAIL_SENDING_ENABLED: "false",
    ADMIN_PASSWORD: "", AUTH_TOKEN_SECRET: "test-only-synthetic-signing-secret-12345"
  });
  const { prisma } = await import("../lib/server/services/prisma.service");
  const { env } = await import("../lib/server/config/env");
  assert.equal(env.databaseUrl, url);
  t.after(async () => { await prisma.$disconnect(); await rm(root, { recursive: true, force: true }); });
  const init = await readFile("prisma/migrations/0_init/migration.sql", "utf8");
  for (const table of ["RuntimeState", "Client", "Job"]) {
    const sql = init.match(new RegExp('CREATE TABLE "' + table + '" [^;]*;'))?.[0];
    assert.ok(sql);
    await prisma.$executeRawUnsafe(sql);
  }
  for (const migration of ["20260824120000_secure_jobs_api", "20260901093000_add_job_visibility_scope", "20270102120000_shared_requirements"]) {
    const sql = await readFile("prisma/migrations/" + migration + "/migration.sql", "utf8");
    for (const statement of sql.match(/ALTER TABLE "Job" ADD COLUMN [^;]*;/g) || []) await prisma.$executeRawUnsafe(statement);
  }
  const { authService } = await import("../lib/server/services/auth.service");
  const { hashPassword } = await import("../lib/server/utils/password");
  const { matchingProfiles, demoSeed } = await import("../scripts/matching-profiles");
  const { sampleRecruitment } = await import("../scripts/agent-sample");
  const { mockInbox } = await import("../lib/server/services/ingestion/mock-source");
  const { MockIngestionWorker } = await import("../lib/server/services/ingestion/worker");
  const { recruitmentReport, indiaDay } = await import("../lib/server/services/ingestion/control-centre");
  const { GET } = await import("../app/api/agents/control-centre/route");
  const { POST } = await import("../app/api/agents/ingestion/route");
  const { POST: search } = await import("../app/api/agents/matching/route");
  const network = t.mock.method(globalThis, "fetch", async () => { throw new Error("No external requests"); });
  const roles: AuthUser["role"][] = ["Managing Director", "Recruiter", "Recruiter", "CEO", "Admin", "TA Manager", "Viewer"];
  const users = roles.map((role,i) => {
    const id = ["mock-exec","mock-recruiter-a","mock-recruiter-b"][i] || "sample-user-" + i;
    return { id, name: "Sample " + i, role, email: id + "@agodly.com", status: "Active", passwordHash: hashPassword("demo-password") };
  });
  const candidates = await matchingProfiles();
  const now = new Date();
  const jobs = sampleRecruitment(candidates, now);
  await prisma.job.createMany({ data: jobs });
  await prisma.runtimeState.createMany({ data: [{ key:"app-state", value:{ users } }, ...demoSeed(candidates)] });
  const tokens = await Promise.all(users.map(async u => (await authService.login(u.email,"demo-password"))!.token));
  const endpoint = "http://localhost/api/agents/control-centre";
  const request = (i: number, body?: object) => new Request(endpoint, {
    headers:{ Authorization:"Bearer " + tokens[i], "Content-Type":"application/json" },
    method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined
  });
  const report = async () => {
    const res = await GET(request(0));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Cache-Control"), "private, no-store");
    return (await res.json()).data as Awaited<ReturnType<typeof import("../lib/server/services/ingestion/control-centre").controlCentre>>;
  };
  const preview = async () => (await (await POST(request(0, { action:"preview" }))).json()).preview;
  const sync = (previewId: string, actor = 0) => POST(request(actor, { action:"sync", previewId }));
  await t.test("only active named executives can open the marked, offline demo", async () => {
    assert.equal((await GET(new Request(endpoint))).status, 401);
    assert.equal((await GET(request(0))).status, 403);
    await prisma.runtimeState.create({data:{key:"mock-ingestion:sandbox",value:"synthetic-only-v1"}});
    for (const i of [1,2,4,5,6]) {
      assert.equal((await GET(request(i))).status,403);
      assert.equal((await POST(request(i,{action:"preview"}))).status,403);
    }
    assert.equal((await GET(request(3))).status,200);
    for (const flag of ["GOOGLE_DRIVE_DISCOVERY_ENABLED","GOOGLE_DRIVE_INGESTION_ENABLED","AI_EMAIL_SENDING_ENABLED"]) {
      process.env[flag] = "true";
      assert.equal((await GET(request(0))).status,404);
      process.env[flag] = "false";
    }
    const empty = await report();
    assert.equal(empty.lastSync,null);
    assert.equal(empty.counts.detected,0);
    assert.equal(empty.uploads.length,2);
  });
  await t.test("job age, pipeline, recruiter and pool counts reconcile, excluding closed jobs", async () => {
    const { recruitment:r } = await report();
    assert.deepEqual(r.open.map(j => j.age),[42,31,23,17,10]);
    assert.deepEqual(r.pipeline.map(s => s.count),[4,3,3,1]);
    assert.deepEqual(r.weeks.map(w => w.count),[2,3,6,6]);
    assert.equal(r.attention.filter(c => c.feedback).length,4);
    assert.equal(r.attention.filter(c => c.due).length,4);
    assert.equal(r.recruiters.reduce((sum,u) => sum+u.pool,0),20);
    assert.equal(r.recruiters.reduce((sum,u) => sum+u.pipeline,0),11);
    assert.equal(indiaDay(new Date("2026-12-28T18:30:00Z")),"2026-12-29");
    const dueToday = { ...candidates[0], parsedData:{ nextFollowUpDate:indiaDay(now) } };
    const boundary = recruitmentReport([dueToday,{...candidates[1],status:"DELETED"}],[],users,now);
    assert.equal(boundary.poolSize,1);
    assert.equal(boundary.attention[0].due,"");
  });
  await t.test("preview is read-only and sync rejects missing, stale or cross-account previews", async () => {
    const worker = new MockIngestionWorker(async () => (await mockInbox()).filter(f => !["mock-revision","mock-similar"].includes(f.id)));
    const before = await preview();
    assert.equal(before.added,8);
    assert.equal((await POST(request(0,{action:"private@example.test"}))).status,400);
    assert.equal((await GET(new Request(endpoint))).status,401);
    const {events} = await report();
    assert.ok(events.every(e => e.group === "Access"));
    for (const status of [200,400,401,403]) assert.ok(events.some(e => e.detail === "HTTP " + status));
    assert.ok(events.some(e => e.action === "Inbox preview"));
    const access = await prisma.runtimeState.findMany({where:{key:{startsWith:"mock-access:v1:"}}});
    assert.doesNotMatch(JSON.stringify(access),/@|Bearer|demo-password|fusion.docx/);
    for (const log of access) assert.deepEqual(Object.keys(log.value as object).sort(),["action","actorId","at","status"]);
    assert.equal((await sync("")).status,400);
    assert.equal((await sync(before.previewId,3)).status,409);
    await worker.scan(users[0]);
    assert.equal((await sync(before.previewId)).status,409);
    const unchanged = await report();
    assert.equal(unchanged.counts.detected,6);
    const pending = await preview();
    assert.equal(pending.added,2);
    assert.equal((await sync(pending.previewId)).status,200);
    assert.equal((await sync(pending.previewId)).status,409);
    const again = await preview();
    assert.equal(again.added,0);
    assert.equal((await sync(again.previewId)).status,200);
    const d = await report();
    assert.ok(d.lastSync);
    assert.deepEqual(d.counts,{detected:8,extracted:5,failed:1,incomplete:1,unsupported:1,
      exact:1,possible:1,updated:1,ready:2,pending:8,imported:0,dismissed:0});
    assert.deepEqual(d.uploads.map(u => u.detected),[4,4]);
    assert.equal(d.events.filter(e => e.group === "Sync").length,3);
    assert.equal(d.events.filter(e => e.group === "Ingestion").length,8);
    assert.equal(d.recruitment.poolSize,20);
  });
  await t.test("approved imports, dismissals and searches update reports without leaking raw input", async () => {
    const worker = new MockIngestionWorker();
    const rows = await worker.queue(users[0]);
    const before = await preview();
    for (const [action, classification] of [["approve","NEW"],["dismiss","EXACT_DUPLICATE"]]) {
      const row = rows.find(r => r.classification === classification)!;
      assert.equal((await POST(request(0,{action,key:row.key,reviewId:row.reviewId}))).status,200);
    }
    assert.equal((await sync(before.previewId)).status,409);
    assert.equal((await search(request(1,{query:"OPM consultant search private-sample-text"}))).status,200);
    const d = await report();
    assert.equal(d.counts.pending,6);
    assert.equal(d.counts.imported,1);
    assert.equal(d.counts.dismissed,1);
    assert.equal(d.recruitment.poolSize,21);
    assert.equal(d.events.filter(e => e.group === "Search").length,1);
    assert.ok(d.events.some(e => e.action === "Approved and imported"));
    assert.ok(d.events.some(e => e.action === "Dismissed"));
    assert.doesNotMatch(JSON.stringify(d),/private-sample-text|resumeText|@example|passwordHash|contractRate|reviewId|mock-inbox-one/);
  });
  await t.test("untrusted values are escaped in activity logs", async () => {
    const app = await readFile("app.js","utf8");
    const helpers = ["escapeHtml","agentTime","agentSelect","agentTable","renderAgentLog"].map(name => {
      const start = app.indexOf("function " + name + "(");
      const end = app.slice(start+1).search(/\n(?:async )?function /);
      return app.slice(start,end < 0 ? undefined : start+1+end);
    }).join("\n");
    const html = runInNewContext(helpers + "\nrenderAgentLog({group:'',limit:20}, data)", {
      data:{ events:[{at:now.toISOString(),actor:"<script>",action:"<b>",detail:"<img src=x>"}] }
    });
    assert.match(html,/&lt;img/);
    assert.doesNotMatch(html,/<script>|<img/);
  });
  await t.test("revocation takes effect even with an existing session", async () => {
    users[0].status = "Inactive";
    await prisma.runtimeState.update({ where:{key:"app-state"},data:{value:{users}} });
    assert.equal((await GET(request(0))).status,403);
  });
  assert.equal(network.mock.callCount(),0);
});
