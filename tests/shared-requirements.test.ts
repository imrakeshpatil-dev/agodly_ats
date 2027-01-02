import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

test("shared requirements protect approval, live state, candidate ownership and submission credit", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "shared-requirements-"));
  const filename = path.join(directory, "test.sqlite");
  Object.assign(process.env, {
    DATABASE_URL: "file:" + filename, AGODLY_DATA_DIR: directory, ADMIN_PASSWORD: "",
    AUTH_TOKEN_SECRET: "test-only-synthetic-signing-secret-12345", AI_PROVIDER: "disabled"
  });
  const db = new Database(filename);
  const migrations = "prisma/migrations";
  for (const entry of (await readdir(migrations, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) db.exec(await readFile(path.join(migrations, entry.name, "migration.sql"), "utf8"));
  }
  db.close();
  const network = t.mock.method(globalThis, "fetch", async () => { throw Error("No external requests"); });
  const { prisma } = await import("../lib/server/services/prisma.service");
  const { appStateStoreService } = await import("../lib/server/services/app-state-store.service");
  const { authService } = await import("../lib/server/services/auth.service");
  const { hashPassword } = await import("../lib/server/utils/password");
  const jobs = await import("../app/api/jobs/route");
  const job = await import("../app/api/jobs/[id]/route");
  const status = await import("../app/api/jobs/[id]/status/route");
  const archive = await import("../app/api/jobs/[id]/archive/route");
  const submission = await import("../app/api/jobs/[id]/submissions/route");
  const ledger = await import("../app/api/jobs/submissions/route");
  const live = await import("../app/api/jobs/live/route");
  const candidate = await import("../app/api/candidates/[id]/route");
  const bootstrap = await import("../app/api/bootstrap/route");
  const abort = new AbortController();

  t.after(async () => {
    abort.abort();
    await prisma.$disconnect();
    await rm(directory, { recursive: true, force: true });
  });
  const pw = hashPassword("synthetic-password");
  const users = [
    { id: "md", role: "Managing Director" },
    { id: "manager-a", role: "TA Manager" },
    { id: "manager-b", role: "TA Manager" },
    { id: "rec-a", role: "Recruiter", managerId: "manager-a" },
    { id: "rec-b", role: "Recruiter", managerId: "manager-b" },
    { id: "viewer", role: "Viewer" },
    { id: "later-inactive", role: "Recruiter" }
  ].map(user => ({ ...user, name: user.id, email: user.id + "@agodly.com", status: "Active", passwordHash: pw }));
  const a = {
    id: "candidate-a", name: "Example Candidate A", status: "ACTIVE", stage: "Qualified", currentRole: "Developer",
    recruiter: "rec-a", ownerUserId: "rec-a", assignedRecruiterId: "rec-a", uploadedByUserId: "rec-a",
    phone: "+91 98765 43210", email: "original@example.test", parsedData: { resumeText: "Private mock CV" }
  };
  const b = { ...a, id: "candidate-b", name: "Example Candidate B", recruiter: "rec-b", ownerUserId: "rec-b",
    assignedRecruiterId: "rec-b", uploadedByUserId: "rec-b", phone: "09876543210", email: "duplicate@example.test" };
  const c = { ...b, id: "candidate-c", name: "Example Candidate C", phone: "", email: "unrelated@example.test" };
  const candidates = { candidates: [a, b, c] };
  const source = [
    { key: "app-state", value: { users } },
    { key: "candidate-store", value: candidates }
  ];
  await prisma.runtimeState.createMany({ data: source });
  await prisma.client.create({ data: { id: "client-1", name: "Mock client" } });
  const tokens = new Map(await Promise.all(users.map(async user =>
    [user.id, (await authService.login(user.email, "synthetic-password"))!.token] as const)));
  await appStateStoreService.updateState({
    users: users.map(user => user.id === "later-inactive" ? { ...user, status: "Inactive" } : user)
  });
  const req = (actor: string, endpoint: string, method = "GET", body?: object) => new Request("http://localhost" + endpoint, {
    method, signal: abort.signal,
    headers: { Authorization: "Bearer " + tokens.get(actor), "Content-Type": "application/json" },
    body: body && JSON.stringify(body)
  });
  const details = { title: "Platform Engineer", description: "Own platform engineering and Terraform delivery.",
    clientId: "client-1", requiredSkills: ["Terraform"], workMode: "REMOTE", remoteScope: "India",
    primaryTimeZone: "Asia/Kolkata", status: "DRAFT" };
  const expectStatus = async (response: Promise<Response>, expected: number) => {
    const result = await response;
    const value = await result.json();
    assert.equal(result.status, expected, JSON.stringify(value));
    return value;
  };
  const readLedger = async (actor: string) => (await expectStatus(ledger.GET(req(actor, "/api/jobs/submissions")), 200)).submissions;
  const visible = async (actor: string) => (await expectStatus(jobs.GET(req(actor, "/api/jobs")), 200)).data.jobs;
  const saved = (await expectStatus(jobs.POST(req("rec-a", "/api/jobs", "POST", details)), 201)).data.job;
  const id = saved.id as string;
  const url = "/api/jobs/" + id;
  const params = { params: { id } };
  const setStatus = (actor: string, next: string, reviewedRevision?: string) =>
    status.POST(req(actor, url + "/status", "POST", { status: next, reviewedRevision, reason: "Synthetic test" }), params);
  const submit = (actor: string, candidateId: string) =>
    submission.POST(req(actor, url + "/submissions", "POST", { candidateId }), params);
  const nextRevision = async (reader: ReadableStreamDefaultReader<Uint8Array>) => {
    const deadline = AbortSignal.timeout(6500);
    for (;;) {
      const result = await new Promise<ReadableStreamReadResult<Uint8Array>>((resolve, reject) => {
        const timeout = () => reject(new Error("No live update received"));
        if (deadline.aborted) return timeout();
        deadline.addEventListener("abort", timeout, { once: true });
        void reader.read().then(resolve, reject).finally(() => deadline.removeEventListener("abort", timeout));
      });
      assert.ok(!result.done);
      const match = new TextDecoder().decode(result.value).match(/event: requirements\ndata: ([a-f0-9]{64})/);
      if (match) return match[1];
    }
  };

  assert.equal(saved.visibilityScope, "RECRUITMENT_TEAM");
  assert.ok(!saved.assignedRecruiterId);
  assert.ok(!saved.approvedAt);
  assert.ok((await visible("md")).some((row: { id: string }) => row.id === id));
  assert.ok((await visible("rec-a")).some((row: { id: string }) => row.id === id));
  for (const actor of ["rec-b", "viewer", "later-inactive"]) {
    assert.ok(!(await visible(actor)).some((row: { id: string }) => row.id === id));
  }
  await expectStatus(jobs.POST(req("md", "/api/jobs", "POST", { ...details, status: "ACTIVE" })), 409);
  await expectStatus(setStatus("rec-a", "ACTIVE", saved.updatedAt), 403);
  await expectStatus(archive.POST(req("rec-a", url + "/archive", "POST", { reason: "Draft" }), params), 403);
  await expectStatus(submit("rec-a", a.id), 404);
  assert.equal((await live.GET(req("viewer", "/api/jobs/live"))).status, 403);
  assert.equal((await live.GET(req("later-inactive", "/api/jobs/live"))).status, 403);
  const streams = await Promise.all(["rec-a", "rec-b"].map(actor => live.GET(req(actor, "/api/jobs/live"))));
  assert.ok(streams.every(stream => stream.ok && stream.headers.get("Cache-Control")?.includes("no-store")));
  const readers = streams.map(stream => stream.body!.getReader());
  const before = await Promise.all(readers.map(nextRevision));
  await expectStatus(setStatus("md", "ACTIVE", "stale"), 409);
  const approved = (await expectStatus(setStatus("md", "ACTIVE", saved.updatedAt), 200)).data.job;
  assert.equal(approved.status, "ACTIVE");
  assert.equal(approved.approvedByUserId, "md");
  assert.ok(approved.approvedAt);
  const after = await Promise.all(readers.map(nextRevision));
  assert.notEqual(after[0], before[0]);
  assert.notEqual(after[1], before[1]);
  for (const actor of ["rec-a", "rec-b", "manager-b"]) {
    assert.ok((await visible(actor)).some((row: { id: string, status: string }) => row.id === id && row.status === "ACTIVE"));
  }
  const snap = await expectStatus(bootstrap.GET(req("rec-b", "/api/bootstrap")), 200);
  assert.ok(JSON.stringify(snap).includes(id));
  assert.ok(!JSON.stringify(snap).includes("Example Candidate A"));
  await expectStatus(job.PATCH(req("rec-a", url, "PATCH", { title: "Edit shared posting" }), params), 403);
  await expectStatus(setStatus("rec-a", "CLOSED"), 403);
  await expectStatus(submit("viewer", a.id), 403);
  await expectStatus(submit("rec-b", a.id), 404);
  await expectStatus(candidate.GET(req("rec-b", "/api/candidates/" + a.id), { params: { id: a.id } }), 404);

  const candidateUrl = "/api/candidates/" + a.id;
  await expectStatus(candidate.PUT(req("rec-a", candidateUrl, "PUT", { jobId: id, stage: "Submitted" }),
    { params: { id: a.id } }), 409);
  const results = await Promise.all([submit("rec-a", a.id), submit("rec-b", b.id)]);
  assert.deepEqual(results.map(result => result.status).sort(), [201, 409],
    JSON.stringify(await Promise.all(results.map(result => result.clone().json()))));
  const first = await prisma.requirementSubmission.findFirstOrThrow({ where: { jobId: id } });
  const winningCandidate = first.candidateId === a.id ? a : b;
  const losingCandidate = first.candidateId === a.id ? b : a;
  assert.equal(first.submittedByUserId, winningCandidate.ownerUserId);
  assert.equal(first.candidateOwnerUserId, winningCandidate.ownerUserId);
  await expectStatus(submit(first.submittedByUserId, first.candidateId), 409);
  assert.deepEqual((await prisma.runtimeState.findUniqueOrThrow({ where: { key: "candidate-store" } })).value, candidates);
  assert.equal((await readLedger(first.submittedByUserId)).length, 1);
  assert.equal((await readLedger(losingCandidate.ownerUserId)).length, 0);
  assert.equal((await readLedger(losingCandidate.ownerUserId === a.ownerUserId ? "manager-a" : "manager-b")).length, 0);
  await prisma.runtimeState.update({ where: { key: "candidate-store" }, data: { value: {
    candidates: candidates.candidates.map(row => row.id === first.candidateId ? { ...row, recruiter: losingCandidate.recruiter,
      ownerUserId: losingCandidate.ownerUserId, uploadedByUserId: losingCandidate.uploadedByUserId,
      assignedRecruiterId: losingCandidate.assignedRecruiterId } : row)
  } } });
  const retained = (await readLedger(first.submittedByUserId))[0];
  assert.equal(retained.submittedByUserId, first.submittedByUserId);
  assert.equal(retained.candidateId, null);

  await expectStatus(setStatus("md", "CLOSED"), 200);
  const closed = await Promise.all(readers.map(async (reader, index) => {
    let revision = await nextRevision(reader);
    if (revision === after[index]) revision = await nextRevision(reader);
    return revision;
  }));
  assert.notEqual(closed[0], after[0]);
  assert.notEqual(closed[1], after[1]);
  for (const actor of ["rec-a", "rec-b"]) {
    assert.ok((await visible(actor)).some((row: { id: string, status: string }) => row.id === id && row.status === "CLOSED"));
  }
  await expectStatus(submit("rec-b", c.id), 409);
  assert.equal(await prisma.jobAudit.count({ where: { jobId: id, action: "APPROVED" } }), 1);
  assert.equal(await prisma.requirementSubmission.count(), 1);
  const { candidateStoreService } = await import("../lib/server/services/candidate-store.service");
  await assert.rejects(candidateStoreService.permanentlyDeleteCandidate(first.candidateId), /Deleted Candidates/);
  assert.equal(await prisma.requirementSubmission.count(), 1);
  const candidatePool = await prisma.runtimeState.findUniqueOrThrow({ where: { key: "candidate-store" } });
  const latestCandidates = (candidatePool.value as typeof candidates).candidates;
  await prisma.runtimeState.update({ where: { key: "candidate-store" }, data: { value: {
    candidates: latestCandidates.map(row => row.id === first.candidateId ? { ...row, status: "DELETED" } : row)
  } } });
  await candidateStoreService.permanentlyDeleteCandidate(first.candidateId);
  assert.equal(await prisma.requirementSubmission.count(), 0);
  await Promise.all(readers.map(reader => reader.cancel()));
  await t.test("management can approve a recruiter draft with edits while keeping its original owner", async () => {
    const draft = (await expectStatus(jobs.POST(req("rec-a", "/api/jobs", "POST",
      { ...details, title: "Cloud Engineer" })), 201)).data.job;
    const approveWithEdits = (actor: string, body: object) => status.POST(req(actor,
      "/api/jobs/" + draft.id + "/status", "POST", { status: "ACTIVE", reviewedRevision: draft.updatedAt, ...body }),
      { params: { id: draft.id } });
    const edits = { draftEdits: { title: "Senior Cloud Engineer", requiredSkills: ["AWS", "Terraform"] } };
    await expectStatus(approveWithEdits("rec-a", edits), 403);
    await expectStatus(approveWithEdits("manager-b", { ...edits, reviewedRevision: "stale" }), 409);
    const before = await prisma.job.findUniqueOrThrow({ where: { id: draft.id } });
    assert.equal(before.status, "DRAFT");
    assert.equal(before.title, draft.title);
    const approved = (await expectStatus(approveWithEdits("manager-b", edits), 200)).data.job;
    assert.equal(approved.title, edits.draftEdits.title);
    assert.deepEqual(approved.requiredSkills, edits.draftEdits.requiredSkills);
    assert.equal(approved.ownerUserId, "rec-a");
    assert.equal(approved.approvedByUserId, "manager-b");
    assert.ok(!approved.assignedRecruiterId);
    assert.equal(approved.status, "ACTIVE");
    assert.equal(await prisma.jobAudit.count({ where: { jobId: draft.id, action: "APPROVED" } }), 1);
  });
  await t.test("recruiters can still update their own candidate stages and draft details", async () => {
    const moved = await expectStatus(candidate.PUT(req("rec-b", "/api/candidates/" + c.id,
      "PUT", { stage: "On Hold" }), { params: { id: c.id } }), 200);
    assert.equal(moved.candidate.stage, "On Hold");
    assert.equal(moved.candidate.ownerUserId, "rec-b");
    const draft = (await expectStatus(jobs.POST(req("rec-a", "/api/jobs", "POST", details)), 201)).data.job;
    const edited = await expectStatus(job.PATCH(req("rec-a", "/api/jobs/" + draft.id, "PATCH",
      { title: "Updated draft", status: "DRAFT" }), { params: { id: draft.id } }), 200);
    assert.equal(edited.data.job.status, "DRAFT");
    assert.equal(edited.data.job.title, "Updated draft");
  });
  await t.test("legacy owners and assignees can view jobs but cannot change status or archive", async () => {
    for (const scope of ["DIRECT_TEAM", "ORGANIZATION"]) {
      const legacy = await prisma.job.create({ data: {
        ...details, visibilityScope: scope, status: "ACTIVE",
        ...(scope === "DIRECT_TEAM" ? { ownerUserId: "rec-a" } : { assignedRecruiterId: "rec-a" })
      } });
      const path = "/api/jobs/" + legacy.id;
      const route = { params: { id: legacy.id } };
      const change = (actor: string, next: string) => status.POST(req(actor, path + "/status", "POST",
        { status: next, reason: "Synthetic test" }), route);
      await expectStatus(job.GET(req("rec-a", path), route), 200);
      for (const next of ["PAUSED", "ON_HOLD", "FILLED", "CANCELLED", "CLOSED", "ARCHIVED"]) {
        await expectStatus(change("rec-a", next), 403);
      }
      await expectStatus(archive.POST(req("rec-a", path + "/archive", "POST", { reason: "Test" }), route), 403);
      await expectStatus(job.PATCH(req("rec-a", path, "PATCH", { status: "CLOSED" }), route), 403);
      await expectStatus(change("manager-b", "CLOSED"), 403);
      assert.deepEqual(await prisma.job.findUniqueOrThrow({ where: { id: legacy.id } }), legacy);
      assert.equal(await prisma.jobAudit.count({ where: { jobId: legacy.id } }), 0);
      await expectStatus(change("manager-a", "CLOSED"), 200);
      await expectStatus(change("rec-a", "ACTIVE"), 403);
      assert.equal((await prisma.job.findUniqueOrThrow({ where: { id: legacy.id } })).status, "CLOSED");
      await expectStatus(change("md", "ACTIVE"), 200);
      await expectStatus(archive.POST(req("manager-a", path + "/archive", "POST", { reason: "Test" }), route), 200);
      await expectStatus(change("rec-a", "DRAFT"), 403);
      assert.equal((await prisma.job.findUniqueOrThrow({ where: { id: legacy.id } })).status, "ARCHIVED");
      assert.equal(await prisma.jobAudit.count({ where: { jobId: legacy.id } }), 3);
    }
  });
  assert.equal(network.mock.callCount(), 0);
});
