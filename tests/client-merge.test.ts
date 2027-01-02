import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

const canonical = { id: "canonical", name: "Alpha Beta Company", contact: "Original contact" };
const duplicate = { id: "duplicate", name: "ABC", contact: "Second contact", email: "alias@example.test" };
const unrelated = { id: "unrelated", name: "ABC North" };
const request = { alias: duplicate.name, clientName: canonical.name };
const linkKey = "sheet-intake:client-links";
const row = (id: string, client = request.alias, role = "Engineer " + id) => [
  id, client, role, "Terraform", "C2C", "High", "Source recruiter", "15 Dec 2026", "17 Jan 2027",
  "1", "Open", "5+", "Day", "Remote", "1500", "INR/hour", "Synthetic requirement"
];

test("merge an approved client alias without losing assignments or restoring the duplicate", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "client-merge-"));
  const filename = path.join(directory, "fixture.sqlite");
  Object.assign(process.env, {
    DATABASE_URL: "file:" + filename, AGODLY_DATA_DIR: directory, AI_PROVIDER: "disabled",
    AGODLY_MOCK_INGESTION: "false", ATS_REQUIREMENTS_SHEET_ENABLED: "true",
    ATS_REQUIREMENTS_SHEET_ID: "synthetic-ats-workbook-for-tests"
  });
  const db = new Database(filename);
  for (const entry of (await readdir("prisma/migrations", { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) db.exec(await readFile(path.join("prisma/migrations", entry.name, "migration.sql"), "utf8"));
  }
  db.close();
  const { prisma } = await import("../lib/server/services/prisma.service");
  t.after(async () => { await prisma.$disconnect(); await rm(directory, { recursive: true, force: true }); });
  const network = t.mock.method(globalThis, "fetch", async () => { throw Error("Unexpected external call"); });
  const { JOB_STATUSES } = await import("../lib/server/services/job-domain");
  const { runtimeStateService: state } = await import("../lib/server/services/runtime-state.service");
  const { reconcileSheet } = await import("../lib/server/services/requirement-intake/sheet-sync");
  const { installSheetClientLink, verifySheetClientLinks } = await import("../lib/server/services/requirement-intake/sheet-client-links");
  const { mergeClientAlias, originalAliasRequest } = await import("../lib/server/services/client-merge");
  const { appStateStoreService } = await import("../lib/server/services/app-state-store.service");

  const source = (reqId: string) => prisma.requirementSheetSource.findUniqueOrThrow({ where: { reqId }, include: { job: true } });
  const snapshot = async () => ({
    clients: await prisma.client.findMany({ orderBy: { id: "asc" } }),
    jobs: await prisma.job.findMany({ orderBy: { id: "asc" } }),
    candidates: await prisma.candidate.findMany({ orderBy: { id: "asc" } }),
    pools: await prisma.candidatePool.findMany({ orderBy: { id: "asc" } }),
    runtime: await prisma.runtimeState.findMany({ orderBy: { key: "asc" } }),
    sources: await prisma.requirementSheetSource.findMany({ orderBy: { reqId: "asc" } }),
    audits: await prisma.jobAudit.findMany({ orderBy: { id: "asc" } })
  });

  // A client with the short name was added after approval of the sheet mapping.
  const draftIds = ["SYN-1", "SYN-2", "SYN-3", "SYN-4"];
  const rows = draftIds.map(id => row(id));
  await state.set("app-state", { clients: [canonical, unrelated] });
  await prisma.client.createMany({ data: [canonical, unrelated] });
  assert.equal((await reconcileSheet(rows)).created, 4);
  await installSheetClientLink({ ...request, draftIds });
  await prisma.client.create({ data: duplicate });
  const draftId = (await source(draftIds[1])).job!.id;
  await prisma.job.update({ where: { id: draftId }, data: { clientId: duplicate.id } });
  await prisma.job.createMany({ data: [
    ...JOB_STATUSES.map(status => ({
      id: status, title: "Synthetic " + status, clientId: duplicate.id, status,
      ownerUserId: "owner", assignedRecruiterId: "recruiter", approvedAt: status === "DRAFT" ? null : new Date()
    })),
    { id: "other-job", title: "Unrelated", clientId: unrelated.id },
    { id: "unassigned", title: "No client" }
  ] });
  const metadata = { owner: "Account manager", industry: "Services" };
  const clients = [canonical, { ...duplicate, ...metadata }, unrelated];
  const profile = (client: typeof unrelated) => ({
    skills: ["ABC"], employer: { name: duplicate.name, clientId: duplicate.id },
    deployment: { clientId: client.id, clientName: client.name, assignedBy: "Manager" },
    stageHistory: [{ clientId: client.id, newStage: "Onboarded" }],
    timeline: [{ clientId: client.id, remarks: "ABC" }],
    submissions: [{ clientId: client.id, submissionId: "prior-submission" }]
  });
  const candidates = [duplicate, unrelated].map((client, i) => ({
    id: "candidate-" + i, name: "Synthetic " + i, jobId: i ? "other-job" : "ACTIVE",
    ownerUserId: "owner-" + i, assignedRecruiterId: "recruiter-" + i, uploadedByUserId: "uploader-" + i,
    parsedData: profile(client)
  }));
  await prisma.candidate.createMany({ data: candidates });
  await state.set("candidate-store", { candidates });
  const placements = candidates.map(c => ({
    id: "placement-" + c.id, candidateId: c.id, jobId: c.jobId, revenue: 500, cost: 300,
    clientId: c.parsedData.deployment.clientId, clientName: c.parsedData.deployment.clientName
  }));
  const jobs = await prisma.job.findMany({ select: { id: true, status: true, clientId: true }, orderBy: { id: "asc" } });
  const bulkUpload = { duplicates: [{ duplicateCandidate: candidates[0] }] };
  const app = { clients, placements, jobs, bulkUpload };
  await prisma.candidatePool.create({ data: {
    name: "Synthetic pool", techStack: "Terraform",
    sourceInsight: { commonClientIds: [canonical.id, duplicate.id, unrelated.id], count: 7 }
  } });
  await state.set("app-state", app);
  const links = [{ alias: "abc", clientId: canonical.id, draftIds }];

  const summary = { alreadyMerged: false, jobs: JOB_STATUSES.length + 1, placements: 1, profiles: 2 };
  await t.test("preview leaves both stores and audit history unchanged", async () => {
    const before = await snapshot();
    const approved = await originalAliasRequest();
    assert.deepEqual(approved, { ...request, alias: "abc", draftIds, approvedClientId: canonical.id });
    assert.deepEqual(await mergeClientAlias(approved, false), summary);
    assert.deepEqual(await snapshot(), before);
  });

  const expectAbort = async () => {
    const before = await snapshot();
    await assert.rejects(mergeClientAlias(request, true));
    assert.deepEqual(await snapshot(), before);
  };

  await t.test("ambiguous names and disagreeing directory IDs abort before any changes", async () => {
    const extra = { id: "ambiguous", name: "  ALPHA  Beta Company " };
    await prisma.client.create({ data: extra });
    await state.set("app-state", { ...app, clients: [...clients, extra] });
    await expectAbort();
    await prisma.client.delete({ where: { id: extra.id } });
    await state.set("app-state", { ...app, clients: [canonical, { ...duplicate, id: "different" }, unrelated] });
    await expectAbort();
    await state.set("app-state", app);
  });

  await t.test("approval must identify the canonical client and the expected sheet jobs", async () => {
    for (const value of [[], [{ ...links[0], draftIds: [] }], [{ ...links[0], clientId: unrelated.id }]]) {
      await state.set(linkKey, value);
      await assert.rejects(originalAliasRequest());
      await expectAbort();
    }
    await state.set(linkKey, links);
    await prisma.job.update({ where: { id: draftId }, data: { clientId: unrelated.id } });
    await expectAbort();
    await prisma.job.update({ where: { id: draftId }, data: { clientId: duplicate.id } });
  });

  await t.test("failure to delete the duplicate rolls back all earlier writes", async () => {
    await prisma.$executeRawUnsafe(`CREATE TRIGGER reject_merge BEFORE DELETE ON Client
      WHEN OLD.id = 'duplicate' BEGIN SELECT RAISE(ABORT, 'synthetic rollback'); END`);
    try {
      await expectAbort();
    } finally {
      await prisma.$executeRawUnsafe("DROP TRIGGER reject_merge");
    }
  });

  const reference = { clientId: canonical.id, clientName: canonical.name };
  const expectedPlacements = [{ ...placements[0], ...reference }, placements[1]];
  const expectedJobs = jobs.map(j => j.clientId === duplicate.id ? { ...j, clientId: canonical.id } : j);
  await t.test("all statuses move, preserving client details, candidate ownership and placement finances", async () => {
    const before = await snapshot();
    assert.deepEqual(await mergeClientAlias(await originalAliasRequest(), true), summary);
    const after = await snapshot();
    assert.deepEqual(after.sources, before.sources);
    assert.deepEqual(after.clients.map(c => c.id), [canonical.id, unrelated.id]);
    assert.equal(after.clients[0].contact, canonical.contact);
    assert.equal(after.clients[0].email, duplicate.email);
    assert.deepEqual(after.clients[1], before.clients.find(c => c.id === unrelated.id));
    assert.deepEqual(after.jobs, before.jobs.map(j => j.clientId === duplicate.id ? { ...j, clientId: canonical.id } : j));
    const movedIds = before.jobs.filter(j => j.clientId === duplicate.id).map(j => j.id).sort();
    const audits = after.audits.filter(a => a.action === "CLIENT_MERGED");
    assert.deepEqual(audits.map(a => a.jobId).sort(), movedIds);
    assert.deepEqual(after.audits.filter(a => a.action !== "CLIENT_MERGED"), before.audits);
    const archive = await state.get<{ jobs: string[]; directory: typeof clients }>("client-merge:" + duplicate.id);
    assert.deepEqual(archive?.jobs.sort(), movedIds);
    assert.deepEqual(archive?.directory, clients.slice(0, 2));
    assert.deepEqual(after.pools, [{ ...before.pools[0], sourceInsight: { commonClientIds: [canonical.id, unrelated.id], count: 7 } }]);
    const parsedData = profile(canonical);
    assert.deepEqual(after.candidates, [
      { ...before.candidates[0], parsedData }, before.candidates[1]
    ]);
    assert.deepEqual(await state.get("candidate-store"), { candidates: [{ ...candidates[0], parsedData }, candidates[1]] });
    const saved = (await state.get<typeof app>("app-state"))!;
    assert.deepEqual(saved.bulkUpload.duplicates[0].duplicateCandidate, { ...candidates[0], parsedData });
    assert.deepEqual(saved.placements, expectedPlacements);
    assert.deepEqual(saved.jobs, expectedJobs);
    assert.deepEqual(saved.clients, [{ ...canonical, ...metadata, email: duplicate.email }, unrelated]);
    assert.deepEqual(await state.get(linkKey), [{ ...links[0], retiredId: duplicate.id, clientName: canonical.name }]);
    assert.deepEqual(await verifySheetClientLinks(), { links: 1, matched: 4, expected: 4 });
  });

  await t.test("reapplying the merge is a no-op", async () => {
    const before = await snapshot();
    assert.equal((await mergeClientAlias(request, true)).alreadyMerged, true);
    assert.deepEqual(await snapshot(), before);
  });

  await t.test("a stale browser save cannot restore the duplicate or redirect placements", async () => {
    const before = await appStateStoreService.getSnapshot([]);
    await appStateStoreService.updateState(structuredClone({
      clients: [...clients, { id: "new-alias", name: " ＡＢＣ " }, { id: "new-full", name: "Alpha  Beta Company" }],
      placements, jobs, bulkUpload
    }));
    const saved = await appStateStoreService.getSnapshot([]);
    assert.deepEqual(saved.clients, before.clients);
    assert.deepEqual(saved.placements, expectedPlacements);
    assert.deepEqual(saved.jobs, expectedJobs);
    const persisted = (await state.get<typeof app>("app-state"))!;
    assert.deepEqual(persisted.clients, before.clients);
    assert.deepEqual(persisted.placements, expectedPlacements);
    assert.deepEqual(persisted.bulkUpload.duplicates[0].duplicateCandidate.parsedData, profile(canonical));
    const invented = { id: "invented", name: "aBc" };
    await assert.rejects(appStateStoreService.updateState({ clients: [invented], jobs: [{ id: "new", clientId: invented.id }] }));
    assert.deepEqual(await state.get("app-state"), persisted);
  });

  await t.test("creating a draft with the retired client ID uses the canonical client", async () => {
    const { jobService } = await import("../lib/server/services/job.service");
    const { authorizationService } = await import("../lib/server/services/authorization.service");
    const user = { id: "recruiter", name: "Recruiter", role: "Recruiter" as const, email: "recruiter@example.test" };
    const context = authorizationService.contextFromUsers(user, [{ ...user, status: "Active" }]);
    const draft = await jobService.create(context, { title: "New draft", clientId: duplicate.id, status: "DRAFT" });
    assert.equal(draft.clientId, canonical.id);
    assert.equal(draft.ownerUserId, user.id);
    assert.equal((await prisma.job.findUniqueOrThrow({ where: { id: String(draft.id) } })).clientId, canonical.id);
    assert.equal(await prisma.client.findUnique({ where: { id: duplicate.id } }), null);
  });

  await t.test("new rows use the approved alias and detect duplicate roles under either spelling", async () => {
    rows.push(row("NEW", "  aBc  ", "New engineer"), row("REPEAT", canonical.name, " NEW   ENGINEER "),
      row("FULL", canonical.name), row("OTHER", unrelated.name));
    assert.equal((await reconcileSheet(rows)).created, 3);
    assert.equal((await source("NEW")).job!.clientId, canonical.id);
    assert.equal((await source("FULL")).job!.clientId, canonical.id);
    assert.equal((await source("OTHER")).job!.clientId, unrelated.id);
    assert.equal((await source("REPEAT")).jobId, null);
    assert.equal((await source("REPEAT")).issue, "Possible existing job");
    assert.equal((await reconcileSheet(rows)).created, 0);
    assert.equal(await prisma.client.count(), 2);
    assert.equal(network.mock.callCount(), 0);
  });
});
