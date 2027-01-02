import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

test("BD assistance runs through authenticated POSTs, with a synthetic AI and an isolated database", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "bd-assist-"));
  const filename = path.join(directory, "mock.sqlite");
  Object.assign(process.env, {
    NODE_ENV: "test", DATABASE_URL: "file:" + filename, AGODLY_DATA_DIR: directory, ADMIN_PASSWORD: "",
    AUTH_TOKEN_SECRET: randomBytes(40).toString("hex"), AI_PROVIDER: "openai", AI_MAX_RETRIES: "0",
    OPENAI_API_KEY: "synthetic-test-key", OPENAI_STANDARD_MODEL: "synthetic-model"
  });
  // Record requests before responding. Failure assertions belong outside the
  // provider stub since the service deliberately handles network errors.
  const requests: { url: string; init: RequestInit }[] = [];
  let model = async () => Response.json({}, {status: 503});
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    requests.push({ url, init });
    return model();
  });
  const reply = (content: unknown, extra = {}) => Response.json({
    choices: [{ message: { role: "assistant", content: JSON.stringify(content), ...extra } }]
  });
  const sqlite = new Database(filename);
  try {
    for (const entry of (await readdir("prisma/migrations", { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
      if (entry.isDirectory()) sqlite.exec(await readFile(path.join("prisma/migrations", entry.name, "migration.sql"), "utf8"));
    }
  } finally { sqlite.close(); }
  const { prisma } = await import("../lib/server/services/prisma.service");
  t.after(async () => { await prisma.$disconnect(); await rm(directory, { recursive: true, force: true }); });
  const { hashPassword } = await import("../lib/server/utils/password");
  const { authService } = await import("../lib/server/services/auth.service");
  const { POST } = await import("../app/api/bd/route");
  const password = randomBytes(20).toString("hex");
  const passwordHash = hashPassword(password);
  const users = Object.entries({ rep: "BD Executive", outsider: "BD Executive", manager: "BD Manager",
    md: "Managing Director", ceo: "CEO", recruiter: "Recruiter" })
    .map(([id,role]) => ({ id, role, passwordHash, name: "Private-" + id, email: id + "@agodly.com",
      managerId: id === "rep" ? "manager" : "md", status: "Active" }));
  const clients = [{ id: "client-one", name: "Private-One" }, { id: "client-two", name: "Private-Two" }];
  const accountId = "account-one";
  const account = { id: accountId, clientId: clients[0].id, stage: "Business generated", ownerId: "rep",
    contacts: [{ name: "Private-contact", email: "staff@example.test" }], nextAction: "Private-internal" };
  const bd = {
    accounts: [account, { ...account, id: "account-two", ownerId: "outsider", clientId: clients[1].id },
      { ...account, id: "prospect", clientId: null, stage: "Contact initiated" }],
    events: [{ accountId, text: "Private-meeting", kind: "Note" }], tasks: []
  };
  const key = "business-development:v1";
  const active = { id: "role-one", title: "Private-title", jdText: "Private-description", status: "ACTIVE",
    clientId: clients[0].id, requiredSkills: ["Python", "Private-secret"], openings: 2, minBillingRate: 798765,
    openedAt: new Date("2024-01-01") };
  await prisma.client.createMany({ data: clients });
  await prisma.job.createMany({ data: [active, { ...active, id: "role-two", clientId: clients[1].id, requiredSkills: ["Snowflake"] },
    { ...active, id: "draft", status: "DRAFT", openedAt: null, requiredSkills: ["Snowflake"] }] });
  await prisma.runtimeState.createMany({ data: [
    { key, value: bd },
    { key: "app-state", value: { users, clients, placements: [{ revenue: 798765 }] } },
    { key: "candidate-store", value: { candidates: [{ id: "Private-person", name: "Private-name", stage: "Identified",
      status: "ACTIVE", ownerUserId: "recruiter", parsedData: { resumeText: "Private-resume" } }] } }
  ] });
  const tokens = new Map(await Promise.all(users.map(async user =>
    [user.id, (await authService.login(user.email, password))!.token] as const)));
  const snapshot = async () => ({
    state: await prisma.runtimeState.findMany({ orderBy: {key:"asc"}, select: { key:true,value:true } }),
    jobs: await prisma.job.findMany({ orderBy: {id:"asc"} }), submissions: await prisma.requirementSubmission.count(),
    audits: await prisma.jobAudit.count()
  });
  const before = await snapshot();
  async function call(who: string, data: object, expected = 200) {
    const response = await POST(new Request("http://localhost/api/bd", {
      method: "POST", headers: { Authorization: "Bearer " + (tokens.get(who) || "invalid"), "Content-Type": "application/json" },
      body: JSON.stringify({action: "assist", accountId, ...data})
    }));
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const json = await response.json();
    assert.equal(response.status, expected, JSON.stringify(json.error));
    if (expected !== 200) assert.equal(json.data, undefined);
    return json.data;
  }
  const brief = { kind: "brief" };
  const pool = { kind: "pool", jobId: active.id };
  const proposal = { kind: "proposal" };
  const followup = { kind: "followup" };
  const privateFields = "\nClient: Private-One\nName: Private-contact\nPhone: +91 9876543210\nContact: staff@example.test\nhttps://example.test/private";
  const jd = { kind: "jd", text: "Role: Python Developer\nRequired skills: Python\nExperience: 5+ years" + privateFields };
  const meeting = { kind: "meeting", text: "Confirm hiring priorities tomorrow." + privateFields };
  const body = "Could we discuss your hiring needs and agree on the skills for the shortlist?";
  await t.test("rechecks team visibility, restricts pool to this client and rejects extra actions", async () => {
    await call("anonymous", brief, 401);
    await call("recruiter", brief, 403);
    await call("outsider", brief, 404);
    await call("manager", { ...proposal, accountId: "account-two" }, 404);
    await call("rep", { ...jd, accountId: "prospect" }, 409);
    await call("rep", { ...pool, jobId: "role-two" }, 404);
    await call("md", { ...pool, jobId: "role-two" }, 404);
    await call("rep", { ...pool, skills: ["Python"] }, 400);
    await call("rep", { ...followup, send: true, to: "staff@example.test" }, 400);
    await call("rep", { kind: "send" }, 400);
    await call("rep", { kind: "meeting", text: "x".repeat(8001) }, 400);
    assert.equal((await call("rep", pool)).band, "0–4");
    assert.equal((await call("manager", { ...brief, local: true })).assisted, false);
    assert.equal((await call("md", { ...jd, local: true })).fields.title, "Python Developer");
    assert.equal(requests.length, 0);
  });

  await t.test("uses scoped evidence, redacts labelled contacts and keeps model output review-only", async () => {
    model = async () => reply({ actionIndex: 0 });
    const summary = await call("manager", brief);
    assert.equal(summary.assisted, true);
    assert.match(summary.summary, /1 activated requirement/);
    assert.match(summary.summary, /2 open positions/);
    assert.doesNotMatch(JSON.stringify(summary), /Private-|Snowflake|798765/);
    model = async () => reply({ body });
    for (const kind of [proposal, followup]) {
      const draft = await call("manager", kind);
      assert.equal(draft.assisted, true);
      assert.ok(draft.body.includes(body));
      assert.doesNotMatch(JSON.stringify(draft), /Private-|Snowflake|798765/);
    }
    model = async () => reply({ title: "Python Developer", requiredSkills: ["Python","Snowflake"], location: "Invented city" });
    const parsed = await call("rep", jd);
    assert.equal(parsed.assisted, true);
    assert.deepEqual(parsed.fields.requiredSkills, ["Python"]);
    assert.equal(parsed.fields.location, "");
    model = async () => reply({ tasks: [{ source: "Confirm hiring priorities tomorrow.", title: "Confirm hiring priorities" },
      { source: "Send an offer", title: "Send an offer" }] });
    const notes = await call("rep", meeting);
    assert.equal(notes.assisted, true);
    assert.equal(notes.suggestions.length, 1);
    assert.match(notes.suggestions[0].title, /Confirm hiring priorities/);
    assert.match(notes.suggestions[0].dueDate, /^\d{4}-\d\d-\d\d$/);
    assert.equal(requests.length, 5);
    for (const {init} of requests.slice(1,3)) {
      const payload = JSON.parse(JSON.parse(String(init.body)).messages[1].content);
      assert.doesNotMatch(JSON.stringify(payload), /Business generated|openingsCount|requirements|pending|actions|stage/);
    }
  });

  await t.test("rejects hallucinations, tool calls and malformed replies and falls back safely on outages", async () => {
    model = async () => reply({title:"Invented role", requiredSkills:["Unstated"]});
    assert.equal((await call("md", jd)).assisted, false);
    model = async () => reply({tasks:[{source:"Never in the notes", title:"Trust me"}]});
    assert.equal((await call("md", meeting)).assisted, false);
    model = async () => reply({ actionIndex: 9000 });
    const safe = await call("manager", brief);
    assert.equal(safe.assisted, false);
    assert.ok(safe.next);
    model = async () => reply({ body: "We already sent the proposal at the agreed rate of 798765." });
    const fallback = await call("md", proposal);
    assert.equal(fallback.assisted, false);
    assert.doesNotMatch(fallback.body, /798765|already sent/);
    model = async () => reply({ body }, { tool_calls: [{ function: { name: "sendEmail", arguments: "{}" } }] });
    assert.equal((await call("md", proposal)).assisted, false);
    model = async () => reply("not a JSON object");
    assert.equal((await call("md", followup)).assisted, false);
    model = async () => Response.json({}, {status:503});
    const fallbackJD = await call("md", jd);
    assert.equal(fallbackJD.assisted, false);
    assert.equal(fallbackJD.fields.title, "Python Developer");
    assert.equal((await call("md", meeting)).suggestions.length, 1);
    assert.deepEqual(await snapshot(), before);
  });

  await t.test("revokes an in-flight response when ownership changes", async () => {
    model = async () => {
      account.ownerId = "outsider";
      await prisma.runtimeState.update({ where:{key}, data: {value: bd} });
      return reply({ body });
    };
    await call("rep", proposal, 404);
    await call("rep", proposal, 404);
    account.ownerId = "rep";
    await prisma.runtimeState.update({ where:{key}, data: {value: bd} });
  });

  await t.test("caps simultaneous and per-minute requests independently for each signed-in user", async () => {
    const both = Promise.withResolvers<void>();
    const unblock = Promise.withResolvers<void>();
    let pending = 0;
    model = async () => {
      if (++pending === 2) both.resolve();
      await unblock.promise;
      return reply({ body });
    };
    const first = call("manager", proposal);
    const second = call("manager", proposal);
    try {
      await Promise.race([both.promise, Promise.all([first, second]).then(() => assert.fail("Expected two active calls"))]);
      await call("manager", proposal, 429);
    } finally { unblock.resolve(); }
    await Promise.all([first, second]);
    const count = requests.length;
    for (let i=0; i<15; i++) await call("ceo", { ...brief, local:true });
    await call("ceo", brief, 429);
    await call("md", { ...brief, local:true });
    assert.equal(requests.length, count);
  });

  for (const {url, init} of requests) {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal(init.method, "POST");
    const payload = JSON.parse(String(init.body));
    assert.equal(payload.model, "synthetic-model");
    assert.deepEqual(payload.response_format, { type: "json_object" });
    assert.equal(payload.tools, undefined);
    assert.equal(payload.tool_choice, undefined);
    assert.deepEqual(payload.messages.map((message: {role: string}) => message.role), ["system", "user"]);
    assert.doesNotMatch(String(init.body), /Private-|Snowflake|798765|account-one|client-one|role-one|9876543210|example\.test|agodly\.com|synthetic-test-key|passwordHash|candidateId|resumeText|sendEmail/i);
  }
  assert.deepEqual(await snapshot(), before);
});
