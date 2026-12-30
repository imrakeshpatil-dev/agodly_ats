import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { parseRequirements } from "../lib/server/services/matching/requirements";
import { screenCandidates } from "../lib/server/services/matching/screen";
import { syntheticDocx, syntheticPdf } from "../lib/server/services/ingestion/mock-source";

test("Phase D ranks only CV evidence from an isolated authorised pool", async t => {
  const root = await mkdtemp(path.join(tmpdir(), "mock-match-test-"));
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
  const ddl = (await readFile("prisma/migrations/0_init/migration.sql", "utf8")).match(/CREATE TABLE "RuntimeState" [^;]*;/)?.[0];
  assert.ok(ddl);
  await prisma.$executeRawUnsafe(ddl);
  const { authService } = await import("../lib/server/services/auth.service");
  const { hashPassword } = await import("../lib/server/utils/password");
  const { matchingProfiles, demoSeed } = await import("../scripts/matching-profiles");
  const { evaluate, scenarios, challenge, diagnostic, fresh } = await import("../scripts/evaluate-matching");
  const { POST } = await import("../app/api/agents/matching/route");
  const { GET: resume } = await import("../app/api/candidates/[id]/resume/route");
  const { MockIngestionWorker } = await import("../lib/server/services/ingestion/worker");
  const network = t.mock.method(globalThis, "fetch", async () => { throw new Error("No external calls"); });
  const rows = await matchingProfiles(root);
  const users = ["mock-exec", "mock-recruiter-a", "mock-recruiter-b", "mock-viewer", "mock-manager"].map((id, i) => ({
    id, name: "Demo " + i, email: id + "@agodly.com", status: "Active",
    role: ["Managing Director", "Recruiter", "Recruiter", "Viewer", "TA Manager"][i],
    managerId: i === 1 ? "mock-manager" : "", passwordHash: hashPassword("synthetic-password")
  }));
  const seed = demoSeed(rows);
  assert.doesNotMatch(JSON.stringify(seed[1]), /150000|180000/);
  await prisma.runtimeState.createMany({ data: [{ key: "app-state", value: { users } }, ...seed] });
  const sessions = await Promise.all(users.map(async u => (await authService.login(u.email, "synthetic-password"))!));
  const endpoint = "http://localhost/api/agents/matching";
  const request = (i: number, query: string | FormData) => new Request(endpoint, {
    method: "POST", headers: { Authorization: "Bearer " + sessions[i].token,
      ...(typeof query === "string" ? { "Content-Type": "application/json" } : {}) },
    body: typeof query === "string" ? JSON.stringify({ query, candidateIds: ["sample-2"], role: "CEO" }) : query
  });
  const call = (i: number, query = "OPM consultants 10+ years") => POST(request(i, query));
  const req = (text: string) => parseRequirements(text, "standard", true);

  await t.test("disabled, unsigned, wrong role and unmarked environments are blocked", async () => {
    assert.equal((await POST(new Request(endpoint, { method: "POST" }))).status, 401);
    assert.equal((await call(0)).status, 403);
    await prisma.runtimeState.create({ data: { key: "mock-ingestion:sandbox", value: "synthetic-only-v1" } });
    process.env.AGODLY_MOCK_INGESTION = "false";
    assert.equal((await call(0)).status, 404);
    process.env.AGODLY_MOCK_INGESTION = "true";
    assert.equal((await call(3)).status, 403);
  });
  await t.test("search, near misses, manager scope, rates and downloads follow ownership", async () => {
    for (const [i, id] of [[1, "sample-1"], [2, "sample-2"], [4, "sample-1"]] as const) {
      const response = await call(i);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("Cache-Control"), "private, no-store");
      const body = await response.json();
      assert.equal(body.searched, 10);
      assert.deepEqual(body.matches.map((r: {id:string}) => r.id), [id]);
      assert.doesNotMatch(JSON.stringify(body), /150000|180000|contractRate|@example|resumeText|"rate"/);
      assert.doesNotMatch(JSON.stringify(body), i === 2 ? /Alex Sample|Casey Sample/ : /Blair Example|Drew Example/);
      assert.equal((await call(i, "OPM\nRate: 180000")).status, 403);
    }
    const executive = await (await call(0, "OPM consultants 10+ years\nRate: 160000")).json();
    assert.equal(executive.searched, 20);
    assert.equal(executive.matches.length, 1);
    assert.match(JSON.stringify(executive.review), /Outside limit/);
    assert.equal((await resume(request(1, ""), { params: { id: "sample-2" } })).status, 404);
    assert.equal((await resume(request(2, ""), { params: { id: "sample-2" } })).status, 200);
  });
  await t.test("real PDF and DOCX JD text is previewed before search, never stored in logs", async () => {
    const line = "Find Oracle OPM consultants with 10+ years of experience";
    for (const [name, bytes] of [["jd.pdf", syntheticPdf([line])], ["jd.docx", await syntheticDocx([line])]] as const) {
      const data = new FormData();
      data.set("jd", new Blob([new Uint8Array(bytes)]), name);
      const preview = await (await POST(request(1, data))).json();
      assert.equal(preview.query, line);
      assert.equal(preview.matches, undefined);
    }
    const records = await prisma.runtimeState.findMany({ where: { key: { startsWith: "mock-matching:audit:" } } });
    assert.ok(records.length >= 6);
    assert.doesNotMatch(JSON.stringify(records), /OPM|Alex Sample|@example/);
  });
  await t.test("37 labelled searches measure retrieval, first place and zero results", async () => {
    const result = await evaluate([...scenarios, ...challenge]);
    assert.deepEqual(result.errors, []);
    assert.equal(result.hits, 43);
    assert.equal(result.top, 28);
    assert.equal(result.emptyCorrect, 9);
    assert.equal(result.precision, 1);
    assert.equal(result.recall, 1);
  });
  await t.test("distinguishes personal delivery from vendor work across twelve additional documents", async () => {
    const result = await evaluate(diagnostic, fresh);
    assert.deepEqual(result.errors, []);
    assert.equal(result.hits, 6);
    assert.equal(result.emptyCorrect, 2);
  });
  await t.test("Phase F, G and H cases require personal work and preserve valid context", async () => {
    const sets = [await import("../scripts/phase-f-matching"), await import("../scripts/phase-g-matching"), await import("../scripts/phase-h-matching")];
    for (const { labels, profiles } of sets) {
      const report = await evaluate(labels, profiles);
      assert.deepEqual(report.errors, []);
      assert.equal(report.retrieved, report.positives);
      assert.equal(report.top, report.nonEmpty);
      assert.equal(report.emptyCorrect, report.empty);
    }
  });
  await t.test("no metadata fallback, keyword stuffing, third-party credit or inactive profiles", () => {
    const c = rows[0];
    for (const resumeText of ["", "Skills: OPM, OPM, OPM", "Partner team implemented OPM.", "I never implemented OPM.", "Training included OPM."]) {
      assert.equal(screenCandidates([{ ...c, parsedData: { resumeText } }], req("OPM")).matches.length, 0);
    }
    for (const status of ["DELETED", "DUPLICATE_PENDING", "MERGED", "IGNORED"] as const) {
      assert.equal(screenCandidates([{ ...c, status }], req("OPM")).searched, 0);
    }
    const result = screenCandidates(rows, req("Oracle OPM"));
    assert.ok(result.review.some(r => r.name === "Casey Sample" && r.adjacent.includes("OPM")));
    for (const row of result.matches) for (const e of row.evidence) {
      assert.ok(String(rows.find(c => c.id === row.id)?.parsedData?.resumeText).includes(e.quote));
    }
  });
  await t.test("identity and terms never influence technical score, unknown limits block eligibility", () => {
    const c = rows[0];
    const original = screenCandidates([c], req("OPM consultant\nPreferred: SQL")).matches[0];
    const changed = { ...c, name: "Anonymous", location: "", email: "", parsedData: { ...c.parsedData, terms: {} } };
    const blocked = screenCandidates([changed], req("OPM consultant\nPreferred: SQL\nAvailability: 30 days")).review[0];
    assert.equal(original.score, blocked.score);
    assert.match(blocked.gaps.join(), /Unconfirmed/);
    assert.deepEqual(original.breakdown.map(b => b.max), [35,25,20,10,10]);
    assert.throws(() => req("OPM\nMandatory: unknownPlatform"), /Unrecognised/);
    assert.throws(() => req("Find a professional"), /No supported/);
    assert.throws(() => parseRequirements("OPM", "toString", true), /scoring/);
  });
  await t.test("approved Phase C CV becomes searchable only for its authorised pool", async () => {
    const worker = new MockIngestionWorker();
    const actor = sessions[0].user;
    await worker.scan(actor);
    const first = (await worker.queue(actor)).find(r => r.classification === "NEW" && r.fileName.endsWith(".docx"));
    assert.ok(first);
    await worker.decide(actor, first.key, first.reviewId, "approve");
    assert.match(JSON.stringify(await (await call(1, "VBCS and OIC")).json()), /Avery Sample/);
    assert.doesNotMatch(JSON.stringify(await (await call(2, "VBCS and OIC")).json()), /Avery Sample/);
  });
  await t.test("revoking access invalidates a previously signed search session", async () => {
    users[1].managerId = "";
    await prisma.runtimeState.update({ where: { key: "app-state" }, data: { value: { users } } });
    assert.equal((await (await call(4)).json()).searched, 0);
    users[1].status = "Inactive";
    await prisma.runtimeState.update({ where: { key: "app-state" }, data: { value: { users } } });
    assert.equal((await call(1)).status, 403);
  });
  assert.equal(network.mock.callCount(), 0);
});
