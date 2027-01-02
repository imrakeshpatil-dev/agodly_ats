import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

const workbook = "synthetic-ats-workbook-for-tests";
const row = (id: string, title = "Platform Engineer", status = "Open") =>
  [id, "Client A", title, "Terraform", "C2C", "High", "Recruiter", "15 Dec 2026", "17 Jan 2027", "2",
    status, "5+", "14:00–22:00", "Remote", "₹1,600.00", "INR/hour", "Experience running Terraform in production."];

test("Sheets intake reads only the pinned Requirements range and fails closed on schema or identity changes", async () => {
  process.env.ATS_REQUIREMENTS_SHEET_ID = workbook;
  const { readRequirements, columns, tabId } = await import("../lib/server/services/requirement-intake/sheet-reader");
  const dataFilters = [{ gridRange: { sheetId: tabId, startRowIndex: 5, startColumnIndex: 1, endColumnIndex: 18 } }];
  const valueRange = { range: "'Requirements'!B6:R1000", values: [columns, row("REQ-1")] };
  const response = (range = valueRange, spreadsheetId = workbook, filters = dataFilters) =>
    Response.json({ spreadsheetId, valueRanges: [{ dataFilters: filters, valueRange: range }] });
  const rows = await readRequirements("synthetic", async (url, init) => {
    assert.equal(url, "https://sheets.googleapis.com/v4/spreadsheets/" + workbook + "/values:batchGetByDataFilter");
    assert.equal(init?.method, "POST");
    assert.equal(init?.redirect, "error");
    assert.equal(init?.cache, "no-store");
    assert.deepEqual(JSON.parse(String(init?.body)), { dataFilters, majorDimension: "ROWS", valueRenderOption: "FORMATTED_VALUE" });
    return response();
  });
  assert.deepEqual(rows, [row("REQ-1")]);
  for (const invalid of [
    response({ ...valueRange, values: [columns.slice(1)] }),
    response({ ...valueRange, range: "Candidates!B6:R1000" }),
    response({ ...valueRange, values: [columns, [...row("REQ-1"), "extra"]] }),
    response(valueRange, "different-workbook"),
    response(valueRange, workbook, [{ gridRange: { ...dataFilters[0].gridRange, sheetId: tabId + 1 } }]),
    new Response(null, { status: 403 })
  ]) await assert.rejects(readRequirements("synthetic", async () => invalid));
});

test("Sheets reconciliation preserves ownership, requires approval and never publishes or overwrites on sync", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "sheet-intake-"));
  const filename = path.join(directory, "fixture.sqlite");
  Object.assign(process.env, {
    DATABASE_URL: "file:" + filename, AGODLY_DATA_DIR: directory, AUTH_TOKEN_SECRET: "test-only-secret-for-intake-auth",
    AI_PROVIDER: "disabled", ADMIN_PASSWORD: "", AGODLY_MOCK_INGESTION: "false",
    ATS_REQUIREMENTS_SHEET_ID: workbook, ATS_REQUIREMENTS_SHEET_ENABLED: "true"
  });
  const sqlite = new Database(filename);
  for (const entry of (await readdir("prisma/migrations", { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) sqlite.exec(await readFile(path.join("prisma/migrations", entry.name, "migration.sql"), "utf8"));
  }
  sqlite.close();
  const { prisma } = await import("../lib/server/services/prisma.service");
  t.after(async () => { await prisma.$disconnect(); await rm(directory, { recursive: true, force: true }); });
  const network = t.mock.method(globalThis, "fetch", async () => { throw Error("Unexpected external call"); });
  const { reconcileSheet, sheetReport, sheetDraft } = await import("../lib/server/services/requirement-intake/sheet-sync");
  const { authService } = await import("../lib/server/services/auth.service");
  const { hashPassword } = await import("../lib/server/utils/password");
  const { GET: getJobs } = await import("../app/api/jobs/route");
  const { GET: getJob, PATCH: updateJob } = await import("../app/api/jobs/[id]/route");
  const { GET, POST } = await import("../app/api/jobs/sheet-intake/route");
  const { POST: approve } = await import("../app/api/jobs/[id]/status/route");
  const users = [
    { id: "mock-manager", name: "Manager", email: "manager@agodly.com", status: "Active", role: "Managing Director" },
    { id: "mock-recruiter", name: "Recruiter", email: "recruiter@agodly.com", status: "Active", role: "Recruiter" }
  ].map(user => ({ ...user, passwordHash: hashPassword("synthetic-password") }));
  const candidateData = { candidates: [{ id: "keep-candidate", ownerUserId: "mock-recruiter", stage: "Qualified" }] };
  await prisma.runtimeState.createMany({ data: [{ key: "app-state", value: { users } }, { key: "candidate-store", value: candidateData }] });
  const candidate = await prisma.candidate.create({ data: { ...candidateData.candidates[0], name: "Test Candidate", assignedRecruiterId: users[1].id } });
  await prisma.client.create({ data: { id: "client-a", name: "Client A" } });
  const login = (email: string) => authService.login(email, "synthetic-password");
  const mgr = (await login(users[0].email))!.token;
  const rec = (await login(users[1].email))!.token;
  const endpoint = "/api/jobs/sheet-intake";
  const request = (token: string, pathname: string, body?: object, method = body ? "POST" : "GET") => new Request("http://localhost" + pathname, {
    method,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: body && JSON.stringify(body)
  });
  const list = async (token: string) => (await (await getJobs(request(token, "/api/jobs"))).json()).data.jobs;
  const item = async (id: string) => (await sheetReport()).items.find(i => i.id === id)!;
  const open = row("REQ-1");
  const hold = row("REQ-2", "QA Engineer", "On hold");
  const closed = row("REQ-3", "Data Analyst", "Closed");
  const badRate = row("REQ-4", "Consultant");
  badRate[14] = "1,2a0";
  const others = [hold, closed, badRate, row("REQ-5", "Architect"), row(" req-5 ", "Architect"),
    row("REQ-6", "Network Engineer", "Maybe"), row("REQ-7", " platform   ENGINEER "), row("", "Missing ID"), []];
  await t.test("rejects malformed dates, headcount, rate, spreadsheet errors and missing fields", () => {
    for (const [index, value] of [[8, "31 Feb 2027"], [9, "two"], [13, ""], [14, "-1000"], [15, "USD/hour"], [16, "#REF!"]] as const) {
      const invalid = [...open];
      invalid[index] = value;
      assert.throws(() => sheetDraft(invalid, "client-a"));
    }
    const monthly = [...open];
    monthly[14] = "₹1,20,000.00";
    monthly[15] = "INR/month";
    assert.equal(sheetDraft(monthly, "client-a").maxBillingRate, 120000);
  });
  await t.test("imports once and quarantines duplicates, invalid or inactive rows even after row reordering", async () => {
    const result = await reconcileSheet([open, ...others]);
    assert.equal(result.created, 1);
    assert.deepEqual(result.invalid, [15]);
    assert.equal((await item("REQ-2")).issue, "Inactive in sheet");
    assert.equal((await item("REQ-3")).issue, "Inactive in sheet");
    assert.match((await item("REQ-4")).issue, /rate/);
    assert.equal((await item("REQ-5")).issue, "Duplicate Req ID");
    assert.equal((await item("REQ-6")).issue, "Check status");
    assert.equal((await item("REQ-7")).issue, "Possible existing job");
    assert.equal((await reconcileSheet([...others, open])).created, 0);
    assert.equal((await item("REQ-1")).row, 7 + others.length);
    assert.equal(await prisma.job.count(), 1);
    assert.equal((await prisma.jobAudit.findFirstOrThrow()).action, "SHEETS_DRAFT");
    await assert.rejects(reconcileSheet([], result.started - 1), /Superseded/);
    assert.equal((await item("REQ-1")).issue, "");
  });
  const saved = await prisma.job.findFirstOrThrow();
  const jobPath = "/api/jobs/" + saved.id;
  const params = { params: Promise.resolve({ id: saved.id }) };
  const activate = (token: string, reviewedRevision = saved.updatedAt.toISOString()) =>
    approve(request(token, jobPath + "/status", { status: "ACTIVE", reviewedRevision }), params);
  const review = (token: string, details: object) => POST(request(token, endpoint, { action: "review", ...details }));
  const applyJd = (token: string, details: object) => POST(request(token, endpoint, { ...details, action: "apply-jd" }));
  await t.test("only active management can see drafts and access the source report", async () => {
    assert.equal(saved.status, "DRAFT");
    assert.equal(saved.visibilityScope, "RECRUITMENT_TEAM");
    assert.equal(saved.ownerUserId, null);
    assert.equal(saved.assignedRecruiterId, null);
    assert.equal(saved.approvedAt, null);
    assert.equal(saved.clientId, "client-a");
    assert.equal(saved.maxBillingRate, 1600);
    assert.equal(saved.billingRateType, "Hourly");
    assert.equal(saved.minExperience, 5);
    assert.equal(saved.workingHours, "14:00–22:00");
    assert.equal(saved.targetClosureAt?.toISOString().slice(0,10), "2027-01-17");
    assert.equal((await list(rec)).length, 0);
    assert.equal((await list(mgr)).length, 1);
    assert.equal((await GET(new Request("http://localhost" + endpoint))).status, 401);
    assert.equal((await GET(request(rec, endpoint))).status, 403);
    assert.equal((await POST(request(rec, endpoint, { action: "sync" }))).status, 403);
    assert.equal((await POST(request(mgr, endpoint, { action: "bogus" }))).status, 400);
    const report = await GET(request(mgr, endpoint));
    assert.equal(report.status, 200);
    assert.equal(report.headers.get("cache-control"), "private, no-store");
    assert.equal((await report.json()).items.length, 7);
    assert.ok([403,404].includes((await activate(rec)).status));
  });
  await t.test("activation fails closed if polling is disabled, missing, failed or at least ten minutes old", async () => {
    const key = "sheet-intake:status";
    const checkedAt = new Date().toISOString();
    process.env.ATS_REQUIREMENTS_SHEET_ENABLED = "false";
    try {
      assert.equal((await activate(mgr)).status, 409);
    } finally {
      process.env.ATS_REQUIREMENTS_SHEET_ENABLED = "true";
    }
    for (const value of [
      { failed: true, checkedAt }, { failed: false, checkedAt: "invalid" },
      { failed: false, checkedAt: new Date(Date.now() - 600_000).toISOString() }
    ]) {
      await prisma.runtimeState.update({ where: { key }, data: { value } });
      assert.equal((await activate(mgr)).status, 409);
    }
    await prisma.runtimeState.delete({ where: { key } });
    assert.equal((await activate(mgr)).status, 409);
    assert.deepEqual(await prisma.job.findFirstOrThrow(), saved);
    await reconcileSheet([open, ...others]);
  });
  await t.test("missing and conflicting source rows block approval without removing the linked job", async () => {
    await reconcileSheet(others);
    const missing = await item("REQ-1");
    assert.equal(missing.issue, "Missing from sheet");
    assert.equal(missing.row, null);
    assert.equal(missing.jobId, saved.id);
    assert.equal((await activate(mgr)).status, 409);
    await reconcileSheet([open, row("req-1"), ...others]);
    assert.equal((await item("REQ-1")).issue, "Duplicate Req ID");
    const conflict = await activate(mgr);
    assert.equal(conflict.status, 409);
    assert.match((await conflict.json()).error.message, /REQ-1.*Duplicate Req ID/);
  });
  await t.test("review is versioned, auditable and cannot activate a held job or overwrite its terms", async () => {
    const revised = [...open];
    revised[10] = "On hold";
    revised[14] = "₹1,850";
    await reconcileSheet([revised, ...others]);
    const change = await item("REQ-1");
    assert.equal(change.issue, "Review sheet changes");
    assert.deepEqual(change.changes.map(c => c.field), ["Status", "Bill ceiling (excl. GST)"]);
    assert.equal((await review(rec, change)).status, 403);
    assert.equal((await review(mgr, { ...change, revision: "stale" })).status, 409);
    assert.equal((await review(mgr, { ...change, jobRevision: "stale" })).status, 409);
    const beforeReview = (await sheetReport()).summary!.review;
    const acknowledged = await review(mgr, change);
    assert.equal(acknowledged.status, 200);
    assert.equal((await acknowledged.json()).summary.review, beforeReview - 1);
    assert.equal((await review(mgr, change)).status, 409);
    assert.equal((await item("REQ-1")).issue, "");
    const held = await activate(mgr);
    assert.equal(held.status, 409);
    assert.match((await held.json()).error.message, /REQ-1.*On hold/);
    assert.deepEqual(await prisma.job.findFirstOrThrow(), saved);
    const audit = await prisma.jobAudit.findFirstOrThrow({ where: { action: "SHEET_CHANGE_REVIEWED" } });
    assert.equal(audit.actorId, users[0].id);
    await reconcileSheet([open, ...others]);
    const pending = await activate(mgr);
    assert.equal(pending.status, 409);
    assert.match((await pending.json()).error.message, /REQ-1.*Review changes/i);
    assert.equal((await review(mgr, await item("REQ-1"))).status, 200);
  });
  await t.test("JD application rejects mixed changes, bad notes, a held row and a stale or failed sync", async () => {
    const updated = [...open];
    updated[16] = "New draft description";
    const before = await prisma.job.findUniqueOrThrow({ where: { id: saved.id } });
    assert.equal((await item("REQ-1")).atsJd, undefined);
    for (const [index, value] of [[10, "Closed"], [10, "On hold"], [14, "1700"], [16, ""],
      [16, "x".repeat(20001)], [16, "#REF!"], [16, "#N/A"]] as const) {
      const invalid = [...updated];
      invalid[index] = value;
      await reconcileSheet([invalid, ...others]);
      const change = await item("REQ-1");
      assert.equal(change.canApplyJd, false);
      assert.equal((await applyJd(mgr, change)).status, 409);
      assert.equal((await item("REQ-1")).issue, "Review sheet changes");
    }
    await reconcileSheet([updated, ...others]);
    const current = await item("REQ-1");
    assert.equal(current.canApplyJd, true);
    for (const value of [
      { failed: true, checkedAt: new Date().toISOString() },
      { failed: false, checkedAt: new Date(Date.now() - 600_000).toISOString() }
    ]) {
      await prisma.runtimeState.update({ where: { key:"sheet-intake:status" }, data: { value } });
      assert.equal((await item("REQ-1")).canApplyJd, false);
      assert.equal((await applyJd(mgr, current)).status, 409);
    }
    assert.deepEqual(await prisma.job.findUniqueOrThrow({ where: { id: saved.id } }), before);
    assert.equal(await prisma.jobAudit.count({ where: { action:"SHEET_JD_APPLIED" } }), 0);
    await reconcileSheet([open, ...others]);
  });
  const sheetJd = "Read-only source text for management to review";
  await t.test("applying a JD requires a current manager decision and leaves the job pending with all other data intact", async () => {
    const updated = [...open];
    updated[16] = "Earlier sheet text";
    await reconcileSheet([updated, ...others]);
    const staleSheet = await item("REQ-1");
    updated[16] = sheetJd;
    await reconcileSheet([updated, ...others]);
    assert.equal((await applyJd(mgr, staleSheet)).status, 409);
    const staleJob = await item("REQ-1");
    const edit = await updateJob(request(mgr, jobPath, { jdText:"Hand edited draft", reviewedRevision:staleJob.jobRevision }, "PATCH"), params);
    assert.equal(edit.status, 200);
    assert.equal((await applyJd(mgr, staleJob)).status, 409);
    const before = await prisma.job.findUniqueOrThrow({ where: { id:saved.id } });
    const change = await item("REQ-1");
    assert.equal(change.atsJd, "Hand edited draft");
    assert.equal(change.canApplyJd, true);
    assert.equal(change.changes[0].before, open[16]);
    assert.equal(change.changes[0].after, sheetJd);
    assert.equal((await applyJd(rec, change)).status, 403);
    assert.equal((await activate(mgr, change.jobRevision)).status, 409);
    const applied = await applyJd(mgr, { ...change, jdText:"Forged request", clientId:"wrong", status:"ACTIVE" });
    assert.equal(applied.status, 200);
    const report = (await applied.json()).items.find((r: { id:string }) => r.id === "REQ-1");
    assert.equal(report.issue, "");
    assert.equal(report.atsJd, undefined);
    assert.equal(report.canApplyJd, false);
    assert.equal((await applyJd(mgr, change)).status, 409);
    const after = await prisma.job.findUniqueOrThrow({ where: { id:saved.id } });
    assert.deepEqual(after, { ...before, jdText:sheetJd, description:sheetJd, updatedAt:after.updatedAt, updatedByUserId:users[0].id });
    assert.ok(after.updatedAt > before.updatedAt);
    assert.equal(report.jobRevision, after.updatedAt.toISOString());
    for (const reviewedRevision of [undefined, "", change.jobRevision]) {
      const staleEdit = await updateJob(request(mgr, jobPath, { jdText:"Old editor", reviewedRevision }, "PATCH"), params);
      assert.equal(staleEdit.status, 409);
      assert.match((await staleEdit.json()).error.message, reviewedRevision
        ? /Reopen the latest draft/
        : /latest ATS update.*copy any unsaved edits.*refresh once/i);
    }
    assert.deepEqual(await prisma.job.findUniqueOrThrow({ where: { id:saved.id } }), after);
    assert.equal((await activate(mgr, change.jobRevision)).status, 409);
    assert.equal((await list(rec)).length, 0);
    const audits = await prisma.jobAudit.findMany({ where: { action:"SHEET_JD_APPLIED" } });
    assert.equal(audits.length, 1);
    assert.equal(audits[0].actorId, users[0].id);
    assert.equal(audits[0].toStatus, "DRAFT");
    assert.equal(audits[0].fromStatus, "DRAFT");
    assert.deepEqual(await prisma.candidate.findMany(), [candidate]);
    await reconcileSheet([updated, ...others]);
    assert.equal((await item("REQ-1")).issue, "");
    assert.equal((await item("REQ-1")).canApplyJd, false);
  });
  await t.test("the published JD and commercial terms reflect manager edits, with draft history private", async () => {
    const edit = async (fields: object) => {
      const reviewedRevision = (await item("REQ-1")).jobRevision;
      const response = await updateJob(request(mgr, jobPath, { ...fields, reviewedRevision }, "PATCH"), params);
      const payload = await response.json();
      assert.equal(response.status, 200, JSON.stringify(payload));
      return payload.data.job;
    };
    const jdText = "Public Terraform role";
    const first = await edit({ jdText, expMin: 6, expMax: 9, rateMin: 1500, rateMax: 1700 });
    assert.equal(first.ownerUserId, "");
    assert.equal(first.assignedRecruiterId, "");
    const savedDraft = await prisma.job.findUniqueOrThrow({ where: { id: saved.id } });
    assert.equal(savedDraft.ownerUserId, null);
    assert.equal(savedDraft.assignedRecruiterId, null);
    assert.equal(first.description, jdText);
    assert.equal(first.jdText, jdText);
    assert.equal(first.minExperience, 6);
    assert.equal(first.maxExperience, 9);
    assert.equal(first.minBillingRate, 1500);
    assert.equal(first.maxBillingRate, 1700);
    const edited = await edit({ expMin: 0, expMax: "", rateMin: "", maxBillingRate: 1750 });
    assert.equal(edited.minExperience, 0);
    assert.equal(edited.maxExperience, null);
    assert.equal(edited.minBillingRate, null);
    assert.equal(edited.rateMax, 1750);
    assert.equal((await activate(mgr, edited.updatedAt)).status, 200);
    const details = async (token: string) => {
      const response = await getJob(request(token, jobPath), params);
      assert.equal(response.status, 200);
      return (await response.json()).data;
    };
    const published = await details(rec);
    assert.equal(published.job.description, jdText);
    assert.equal(published.job.jdText, jdText);
    assert.ok(!JSON.stringify(published).includes(open[16]));
    assert.ok(!JSON.stringify(published).includes(sheetJd));
    assert.ok(!JSON.stringify(published).includes("Hand edited draft"));
    await reconcileSheet([open, ...others]);
    const active = await item("REQ-1");
    assert.equal(active.canApplyJd, false);
    assert.equal((await applyJd(mgr, active)).status, 409);
    assert.equal((await details(rec)).job.jdText, jdText);
    assert.ok(published.audit.some((a: { action: string }) => a.action === "APPROVED"));
    assert.ok(JSON.stringify((await details(mgr)).audit).includes(open[16]));
    assert.equal((await list(rec))[0].status, "ACTIVE");
    await reconcileSheet([row("REQ-1", open[2], "Closed"), ...others]);
    assert.equal((await item("REQ-1")).issue, "Review sheet changes");
    assert.equal((await list(rec))[0].status, "ACTIVE");
  });
  await t.test("opening a held row creates one draft and deleting the draft does not resurrect it", async () => {
    const reopened = [open, row("REQ-2", hold[2], "Active"), ...others.slice(1)];
    assert.equal((await reconcileSheet(reopened)).created, 1);
    const draft = await item("REQ-2");
    assert.equal(draft.jobStatus, "DRAFT");
    await prisma.job.delete({ where: { id: draft.jobId! } });
    assert.equal((await reconcileSheet(reopened)).created, 0);
    assert.equal((await item("REQ-2")).issue, "ATS job removed");
  });
  await t.test("a manager can resolve one JD change, edit the draft and approve it atomically", async t => {
    const keep = row("KEEP-JD", "Security Engineer");
    const apply = row("APPLY-JD", "Network Engineer");
    const incomplete = row("ADD-CLIENT", "Solutions Engineer");
    incomplete[1] = "Unmatched client";
    const refresh = (first = keep) => reconcileSheet([open, ...others, first, apply, incomplete]);
    await refresh();
    const submit = (token: string, id: string, fields: object) =>
      approve(request(token, "/api/jobs/" + id + "/status", { status: "ACTIVE", ...fields }), { params: { id } });
    const snapshot = async (id: string) => ({
      job: await prisma.job.findUniqueOrThrow({ where: { id } }),
      source: await prisma.requirementSheetSource.findUniqueOrThrow({ where: { jobId: id } }),
      audits: await prisma.jobAudit.findMany({ where: { jobId: id }, orderBy: { id: "asc" } })
    });
    const reject = async (id: string, fields: object, statuses = [409], token = mgr) => {
      const before = await snapshot(id);
      const response = await submit(token, id, fields);
      assert.ok(statuses.includes(response.status), response.status + " " + await response.text());
      assert.deepEqual(await snapshot(id), before);
    };
    const edits = { title: "Reviewed engineer", jdText: "Manager approved job description", rateMax: 1750 };
    const keepId = (await item(keep[0])).jobId!;
    keep[16] = "First pending source version";
    apply[16] = "Use this latest public sheet description";
    await refresh();
    const stale = await item(keep[0]);
    keep[16] = "Latest internal notes, keep private";
    await refresh();
    const packet = async (reqId: string, choice: string) => {
      const current = await item(reqId);
      return { reviewedRevision: current.jobRevision, draftEdits: edits, sheetDecision: { revision: current.revision, choice } };
    };

    await t.test("rejects recruiters, missing decisions, stale revisions, forged ownership and invalid edits without partial writes", async () => {
      const body = await packet(keep[0], "keep");
      await reject(keepId, body, [403, 404], rec);
      await reject(keepId, { ...body, reviewedRevision: undefined });
      await reject(keepId, { ...body, reviewedRevision: "stale" });
      await reject(keepId, { ...body, sheetDecision: undefined });
      await reject(keepId, { ...body, sheetDecision: { choice: "keep", revision: stale.revision } });
      await reject(keepId, await packet(keep[0], "invalid"), [400, 409]);
      for (const bad of [{ ownerUserId: users[1].id }, { clientId: "unknown" }, { requiredSkills: [] }]) {
        await reject(keepId, { ...body, draftEdits: { ...edits, ...bad } }, [400]);
      }
      assert.equal(await prisma.client.count({ where: { id: "unknown" } }), 0);
    });

    await t.test("neither choice bypasses held, mixed, malformed or stale sheet data", async () => {
      for (const [index, value] of [[10, "On hold"], [14, "1900"], [16, "#REF!"], [16, ""]] as const) {
        const invalid = [...keep];
        invalid[index] = value;
        await refresh(invalid);
        for (const choice of ["keep", "apply-jd"]) await reject(keepId, await packet(keep[0], choice));
      }
      await refresh();
      const body = await packet(keep[0], "apply-jd");
      await prisma.runtimeState.update({ where: { key: "sheet-intake:status" }, data: { value: {
        failed: false, checkedAt: new Date(Date.now() - 600_000).toISOString()
      } } });
      await reject(keepId, body);
      await refresh();
    });

    await t.test("an approval audit failure rolls back the draft edit and source review too", async () => {
      await prisma.$executeRawUnsafe(`CREATE TRIGGER reject_approval BEFORE INSERT ON JobAudit
        WHEN NEW.action = 'APPROVED' BEGIN SELECT RAISE(ABORT, 'synthetic rollback'); END`);
      try {
        await reject(keepId, await packet(keep[0], "keep"), [500]);
      } finally {
        await prisma.$executeRawUnsafe("DROP TRIGGER reject_approval");
      }
    });

    for (const [source, choice, action] of [
      [keep, "keep", "SHEET_CHANGE_REVIEWED"], [apply, "apply-jd", "SHEET_JD_APPLIED"]
    ] as const) {
      await t.test("approves once with " + choice + " and preserves the chosen JD across another sync", async () => {
        const id = (await item(source[0])).jobId!;
        const body = await packet(source[0], choice);
        const approved = await submit(mgr, id, body);
        assert.equal(approved.status, 200, await approved.text());
        const result = await snapshot(id);
        const expected = choice === "keep" ? edits.jdText : source[16];
        assert.equal(result.job.status, "ACTIVE");
        assert.equal(result.job.approvedByUserId, users[0].id);
        assert.ok(result.job.approvedAt);
        assert.equal(result.job.ownerUserId, null);
        assert.equal(result.job.assignedRecruiterId, null);
        assert.equal(result.job.visibilityScope, "RECRUITMENT_TEAM");
        assert.equal(result.job.title, edits.title);
        assert.equal(result.job.jdText, expected);
        assert.equal(result.job.description, expected);
        assert.equal(result.job.maxBillingRate, edits.rateMax);
        assert.equal(result.job.clientId, "client-a");
        assert.equal(result.source.issue, "");
        assert.deepEqual(result.source.original, source);
        for (const event of [action, "UPDATED", "APPROVED"]) {
          const audit = result.audits.filter(a => a.action === event);
          assert.equal(audit.length, 1, event);
          assert.equal(audit[0].actorId, users[0].id);
        }
        const visible = await getJob(request(rec, "/api/jobs/" + id), { params: { id } });
        assert.equal(visible.status, 200);
        const published = (await visible.json()).data;
        assert.equal(published.job.jdText, expected);
        assert.ok(!JSON.stringify(published).includes(keep[16]));
        assert.ok(!JSON.stringify(published).includes(open[16]));
        const retry = await submit(mgr, id, body);
        assert.ok([200, 409].includes(retry.status));
        await refresh();
        assert.deepEqual(await snapshot(id), result);
      });
    }
    await t.test("an incomplete draft requires a real client and can be completed during approval without a sheet decision", async () => {
      const draft = await item(incomplete[0]);
      const id = draft.jobId!;
      const body = { reviewedRevision: draft.jobRevision, draftEdits: { title: "Complete requirement" } };
      await reject(id, body, [400]);
      const response = await submit(mgr, id, { ...body, draftEdits: { ...body.draftEdits, clientId: "client-a" } });
      assert.equal(response.status, 200, await response.text());
      const { job, audits } = await snapshot(id);
      assert.equal(job.clientId, "client-a");
      assert.equal(job.status, "ACTIVE");
      assert.equal(job.title, body.draftEdits.title);
      assert.equal(audits.filter(a => a.action === "APPROVED").length, 1);
      assert.deepEqual(await prisma.candidate.findMany(), [candidate]);
    });
  });
  await t.test("revoked managers lose access immediately and candidate records remain unchanged", async () => {
    await prisma.runtimeState.update({ where: { key: "app-state" }, data: { value: { users: [{ ...users[0], status: "Archived" }, users[1]] } } });
    assert.ok([401,403].includes((await GET(request(mgr, endpoint))).status));
    assert.ok([401,403].includes((await POST(request(mgr, endpoint, { action: "review" }))).status));
    assert.ok([401,403].includes((await applyJd(mgr, await item("REQ-1"))).status));
    assert.deepEqual((await prisma.runtimeState.findUniqueOrThrow({ where: { key: "candidate-store" } })).value, candidateData);
    assert.deepEqual(await prisma.candidate.findMany(), [candidate]);
    assert.equal(network.mock.callCount(), 0);
  });
});
