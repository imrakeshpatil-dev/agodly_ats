import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

test("BD delivery scopes job metrics, unlinked sources, feedback and renewals without exposing candidate data", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "bd-delivery-"));
  const filename = path.join(directory, "mock.sqlite");
  Object.assign(process.env, { DATABASE_URL: "file:" + filename, AGODLY_DATA_DIR: directory, AI_PROVIDER: "disabled" });
  const db = new Database(filename);
  const migrations = "prisma/migrations";
  for (const entry of (await readdir(migrations, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) db.exec(await readFile(path.join(migrations, entry.name, "migration.sql"), "utf8"));
  }
  db.close();
  const { prisma } = await import("../lib/server/services/prisma.service");
  t.after(async () => {
    await prisma.$disconnect();
    await rm(directory, { recursive: true, force: true });
  });
  t.mock.method(globalThis, "fetch", async () => { throw Error("No external requests"); });
  const { bdDelivery } = await import("../lib/server/services/bd-delivery");
  const accounts = [{ id: "account", clientId: "a" }, { id: "prospect", clientId: null }];
  const clients = [{ id: "a", name: "Sample Alpha" }, { id: "b", name: "Private Beta" },
    { id: "c", name: "Ambiguous" }, { id: "d", name: "Ambiguous" }];
  await prisma.client.createMany({ data: clients });
  const date = (d: number) => new Date(Date.UTC(2020, 0, d)).toISOString();
  const shared = { id: "shared", clientId: "a", status: "ACTIVE", title: "Engineer", openedAt: date(1),
    visibilityScope: "RECRUITMENT_TEAM", jobType: "C2C", requiredSkills: ["SQL", "Analytics"], minBillingRate: 890123, jdText: "Private JD" };
  await prisma.job.createMany({ data: [
    shared,
    { ...shared, id: "outside", clientId: "b", title: "Private role" },
    { ...shared, id: "legacy", visibilityScope: "DIRECT_TEAM" },
    { ...shared, id: "closed", status: "CLOSED", closedAt: date(10) },
    { ...shared, id: "draft", status: "DRAFT", openedAt: null },
    { ...shared, id: "never-opened", status: "ARCHIVED", openedAt: null },
    { ...shared, id: "unassigned", status: "DRAFT", openedAt: null, clientId: null }
  ] });
  const row = (reqId: string, client: string, status = "Open", issue = "Check role, client, dates, seats or rate") => {
    const latest = [reqId, client, "Developer", "", "", "", "Private owner", "", "", "2", status, "", "", "", "890123"];
    return { reqId, latest, original: latest, rowNumber: 7, issue };
  };
  await prisma.requirementSheetSource.createMany({ data: [
    { ...row("REF-1", "Sample Alpha", "Open", "Review sheet changes"), jobId: "shared", imported: true },
    row("REF-2", "SAMPLE"),
    row("REF-3", "Private Beta"),
    row("REF-4", "Ambiguous"),
    row("REF-5", "Sample Alpha", "Closed"),
    row("REF-6", "Sample Alpha", "Open", "Duplicate Req ID"),
    { ...row("REF-7", "Sample Alpha"), rowNumber: null },
    { ...row("REF-8", "Sample Alpha"), jobId: "unassigned", imported: true }
  ] });
  const submission = { jobId: "legacy", clientId: "a", submissionDate: date(2), interviewStatus: "Interview" };
  const person = { id: "person-one", status: "ACTIVE", name: "Private name", stage: "Onboarded", jobId: "shared",
    parsedData: { resumeText: "Private text", stageHistory: [
      { ...submission, movementDate: date(2), newStage: "Submitted" },
      { ...submission, movementDate: date(3), newStage: "Interview" },
      { ...submission, movementDate: date(4), newStage: "Offer" },
      { ...submission, movementDate: date(5), newStage: "Onboarded" },
      { movementDate: date(1), newStage: "Offer" },
      { jobId: "shared", clientId: "b", newStage: "Offer" }
    ], submissions: [submission, { ...submission, submissionDate: date(3) }] } };
  const second = { id: "person-two", status: "ACTIVE", stage: "Onboarded", parsedData: {
    stageHistory: [{ jobId: "shared", newStage: "Onboarded", movementDate: date(3) }],
    submissions: [{ ...submission, jobId: "shared", submissionDate: date(1), interviewStatus: "Not Scheduled" }]
  } };
  const candidates = [person, second, { ...person, id: "person-deleted", status: "DELETED" },
    { id: "person-merged", status: "MERGED", mergedInto: person.id },
    { id: "person-withdrawn", status: "ACTIVE", parsedData: { submissions: [
      { ...submission, submissionStatus: "Withdrawn" }
    ] } }
  ];
  await prisma.runtimeState.createMany({ data: [
    { key: "app-state", value: { clients } },
    { key: "candidate-store", value: { candidates } },
    { key: "sheet-intake:client-links", value: [{ alias: "sample", clientName: "Sample Alpha", clientId: "a", draftIds: [] }] }
  ] });
  await prisma.requirementSubmission.createMany({ data: [
    { jobId: "shared", candidateId: person.id, submittedAt: date(3) },
    { jobId: "shared", candidateId: "person-merged", submittedAt: date(4) },
    { jobId: "shared", candidateId: "person-deleted", submittedAt: date(2) },
    { jobId: "shared", candidateId: second.id, submittedAt: date(6) },
    { jobId: "closed", candidateId: second.id, submittedAt: date(5) }
  ].map(s => ({ ...s, submittedByUserId: "recruiter", submittedByName: "Private recruiter" })) });
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
  const contract = { jobId: "shared", clientId: "a", candidateId: person.id, projectStartDate: date(5), billingStatus: "Active",
    projectEndDate: today, monthlyRevenue: 890123, monthlyCost: 123890, engagementType: "Contractual" };
  const interview = { jobId: "shared", candidateId: person.id, status: "Completed" };
  const app = {
    interviews: [interview, interview, { ...interview, candidateId: second.id, status: "Cancelled" }],
    placements: [
      contract, contract,
      { ...contract, candidateId: second.id, billingStatus: "Not Started" },
      { ...contract, jobId: "draft", projectStartDate: "2999-01-01" },
      { ...contract, jobId: "outside" },
      { ...contract, jobId: "closed", projectEndDate: date(8) },
      { ...contract, jobId: "legacy", engagementType: "FTE", date: date(3) },
      { ...contract, jobId: "", candidateId: second.id },
      { ...contract, clientId: "b", candidateId: second.id },
      { ...contract, candidateId: "person-deleted" }
    ]
  };
  const feedback = (d: number, outcome: string) => ({ kind: "Feedback", jobId: "shared", createdAt: date(d), outcome });
  const read = (...events: ReturnType<typeof feedback>[]) => prisma.$transaction(tx => bdDelivery(tx, accounts, app, events));
  const snapshot = await read();
  const { requirements, renewals } = snapshot;
  assert.deepEqual(requirements.map(r => r.id).sort(), ["closed", "draft", "legacy", "never-opened", "shared", "sheet:REF-2", "sheet:REF-8"]);
  assert.doesNotMatch(JSON.stringify(snapshot), /Private|person-|890123|123890|recruiter|candidateId/);
  const actual = requirements.find(r => r.id === "shared")!;
  assert.equal(actual.countsAsDemand, true);
  assert.equal(requirements.find(r => r.id === "never-opened")!.countsAsDemand, false);
  assert.equal(actual.jobType, "C2C");
  assert.deepEqual(actual.requiredSkills, ["SQL","Analytics"]);
  assert.deepEqual(actual.joinDates, ["2020-01-05"]);
  assert.deepEqual(requirements.find(r => r.id === "legacy")?.joinDates, ["2020-01-03"]);
  assert.equal(actual.reference, "REF-1");
  assert.equal(actual.source, "Google Sheets");
  assert.equal(actual.issue, "Review sheet changes");
  assert.equal(actual.firstSubmissionAt, date(3));
  assert.equal(actual.lastSubmissionAt, date(6));
  assert.equal(actual.pendingSince, date(3));
  assert.deepEqual([actual.submissions, actual.interviews, actual.offers, actual.joins], [2, 1, 0, 1]);
  const legacy = requirements.find(r => r.id === "legacy")!;
  assert.deepEqual([legacy.submissions, legacy.interviews, legacy.offers, legacy.joins], [1, 1, 1, 1]);
  assert.equal(requirements.find(r => r.id === "closed")!.pendingSince, null);
  assert.equal(requirements.find(r => r.id === "draft")!.joins, 0);
  assert.match(requirements.find(r => r.id === "sheet:REF-8")!.issue, /client link/);
  const missing = requirements.find(r => r.id === "sheet:REF-2")!;
  assert.equal(missing.status, "UNLINKED");
  assert.equal(missing.reference, "REF-2");
  assert.equal(missing.accountId, "account");
  assert.equal(missing.openings, 2);
  assert.deepEqual(snapshot.placements, [{ accountId:"account", activeContracts:2, closedContracts:1, fte:1 }]);
  assert.equal(renewals.length, 2);
  assert.ok(renewals.every(r => r.endDate === today && r.count === 1 && r.accountId === "account"));
  assert.deepEqual(renewals.map(r => r.jobId), ["shared", null]);
  const pending = async (...events: ReturnType<typeof feedback>[]) =>
    (await read(...events)).requirements.find(r => r.id === "shared")!.pendingSince;
  assert.equal(await pending(feedback(4, "Rejected")), date(6));
  assert.equal(await pending(feedback(7, "Selected"), feedback(5, "Pending")), null);
  assert.equal(await pending(feedback(9, "Pending"), feedback(8, "Pending"), feedback(7, "Interview")), date(8));
  assert.equal(await pending(feedback(4, "Pending")), date(3));
  assert.deepEqual(await prisma.$transaction(tx => bdDelivery(tx, [{ id: "prospect", clientId: null }], app, [])),
    { requirements: [], renewals: [], placements: [] });
  assert.equal((await prisma.$transaction(tx => bdDelivery(tx, [{ id: "ambiguous", clientId: "c" }], app, []))).requirements.length, 0);
  assert.deepEqual((await prisma.runtimeState.findUnique({ where: { key: "candidate-store" } }))?.value, { candidates });
  assert.equal(await prisma.requirementSubmission.count(), 5);
});
