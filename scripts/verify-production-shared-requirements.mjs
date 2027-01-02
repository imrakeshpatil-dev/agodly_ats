import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const base = "https://admin.agodly.com";
const nonce = randomBytes(5).toString("hex");
const title = "Temporary ATS release verification " + nonce;
const accounts = ["TA Manager", "Recruiter", "Recruiter"].map((role, index) => ({
  id: "ats-release-" + nonce + "-" + index,
  email: "ats-release-" + nonce + "-" + index + "@agodly.com",
  name: "ATS Release " + nonce + " " + index, role, status: "Active"
}));
accounts[1].managerId = accounts[0].id;
accounts[2].managerId = accounts[0].id;
const auth = [];
const created = [];
const streams = new AbortController();
let id;
let admin;
let usersCreated = false;

async function request(route, token, { method = "GET", body, status = 200 } = {}) {
  const response = await fetch(base + route, {
    method, redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { Accept: "application/json", ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  assert.equal(response.status, status, method + " " + route);
  return response.json();
}
const login = (email, password) => request("/api/auth/login", null, { method: "POST", body: { email, password } });
const syncUsers = users => request("/api/bootstrap/sync", admin.token, { method: "POST", body: { users } });
const jobPath = () => "/api/jobs/" + id;
const setStatus = (actor, status, expected, reviewedRevision) => request(jobPath() + "/status", actor.token, {
  method: "POST", status: expected, body: { status, reason: "Temporary release verification", reviewedRevision }
});
const listJobs = async actor => (await request("/api/jobs", actor.token)).data.jobs;
const listSubmissions = async actor => (await request("/api/jobs/submissions", actor.token)).submissions.filter(row => row.jobId === id);

async function live(actor) {
  const response = await fetch(base + "/api/jobs/live", {
    redirect: "error", headers: { Accept: "text/event-stream", Authorization: "Bearer " + actor.token },
    signal: streams.signal
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/event-stream/);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  return async () => {
    const timeout = setTimeout(() => streams.abort(), 12000);
    try {
      for (;;) {
        const boundary = buffer.indexOf("\n\n");
        if (boundary >= 0) {
          const event = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          if (event.startsWith("event: requirements\ndata: ")) return event.trim();
        } else {
          const { done, value } = await reader.read();
          if (done) throw Error("Live requirement stream closed before the next update");
          buffer += decoder.decode(value, { stream: true });
        }
      }
    } finally {
      clearTimeout(timeout);
    }
  };
}

function runAttribution(assets, data, jobId) {
  const start = assets.indexOf("function getPerformanceRequirementSubmissions()");
  const end = assets.indexOf("function renderRecruitingAnalyticsFilters(", start);
  assert.ok(start >= 0 && end > start);
  return runInNewContext(assets.slice(start, end) + "\ngetRecruitingAnalytics().rows", {
    state: data,
    ui: { performance: { period: "all", recruiter: "all", jobId, clientId: "all", team: "all", stage: "all" }, search: "" },
    findById: (rows, id) => rows.find(row => row.id === id),
    isSharedRequirement: job => job?.visibilityScope === "RECRUITMENT_TEAM",
    isCandidateDeleted: candidate => candidate.status === "DELETED",
    canCurrentUserAccessCandidate: () => true,
    canCurrentUserAccessExecutiveFinance: () => false,
    getAnalyticsPeriodBounds: () => ({ startDate: "2000-01-01", endDate: "2299-12-31" }),
    isAnalyticsDateInPeriod: () => true,
    getFinancePeriodLabel: () => "All time",
    normalizePersonKey: value => String(value || "").toLowerCase(),
    normalizeMonthlyTarget: () => 0,
    getPipelineBoardStage: row => row.stage,
    PIPELINE_INACTIVE_STAGES: new Set()
  });
}

try {
  assert.ok(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD, "Production admin environment is required");
  admin = await login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  const before = await request("/api/bootstrap", admin.token);
  const clientId = before.data.clients.find(client => client.id)?.id;
  assert.ok(clientId, "A production client reference is required");
  await syncUsers(accounts);
  usersCreated = true;
  for (const account of accounts) {
    const password = randomBytes(32).toString("base64url");
    await request("/api/auth/password", admin.token, { method: "POST", body: { userId: account.id, newPassword: password } });
    auth.push(await login(account.email, password));
  }
  const [manager, a, b] = auth;
  const draft = (await request("/api/jobs", a.token, {
    method: "POST", status: 201, body: {
      title, clientId, status: "DRAFT", requiredSkills: ["Release verification"],
      jdText: "Temporary internal ATS release verification. No recruiting action is required.",
      workMode: "REMOTE", remoteScope: "India", primaryTimeZone: "Asia/Kolkata"
    }
  })).data.job;
  id = draft.id;
  assert.ok((await listJobs(manager)).some(row => row.id === id && row.status === "DRAFT"));
  assert.ok(!(await listJobs(b)).some(row => row.id === id));
  await setStatus(a, "ACTIVE", 403, draft.updatedAt);
  const updates = await Promise.all([live(a), live(b)]);
  const initial = await Promise.all(updates.map(next => next()));
  const approval = await setStatus(manager, "ACTIVE", 200, draft.updatedAt);
  assert.equal(approval.data.job.approvedByUserId, manager.user.id);
  assert.ok(approval.data.job.approvedAt);
  const approved = await Promise.all(updates.map(next => next()));
  for (const [index, actor] of [a, b].entries()) {
    assert.notEqual(approved[index], initial[index]);
    assert.ok((await listJobs(actor)).some(row => row.id === id && row.status === "ACTIVE" && !row.assignedRecruiterId));
  }
  console.log("PASS management approval, cross-recruiter visibility and live activation through HTTPS");

  const profile = (await request("/api/candidates", a.token, {
    method: "POST", status: 201, body: {
      name: "Temporary ATS Release Candidate " + nonce, email: "ats-release-" + nonce + "@example.invalid",
      currentRole: "Synthetic test profile", source: "Production release verification"
    }
  })).candidate;
  created.push(profile);
  const candidatePath = "/api/candidates/" + profile.id;
  await request(candidatePath, b.token, { status: 404 });
  const requestSubmission = token => fetch(base + jobPath() + "/submissions", {
    method: "POST", signal: AbortSignal.timeout(15000), redirect: "error",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ candidateId: profile.id })
  });
  const duplicates = await Promise.all([requestSubmission(a.token), requestSubmission(a.token)]);
  assert.deepEqual(duplicates.map(response => response.status).sort(), [201, 409]);
  const owned = (await request(candidatePath, a.token)).candidate;
  for (const field of ["ownerUserId", "assignedRecruiterId", "updatedAt", "stage"]) assert.equal(owned[field], profile[field]);
  assert.equal((await listSubmissions(b)).length, 0);
  const ledger = await listSubmissions(manager);
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].submittedByUserId, a.user.id);
  assert.equal(ledger[0].candidateId, profile.id);

  const deployedScript = await fetch(base + "/ats-script", { signal: AbortSignal.timeout(15000), redirect: "error" });
  assert.equal(deployedScript.status, 200);
  const servedScript = await deployedScript.text();
  assert.equal(servedScript, await readFile("app.js", "utf8"), "Production browser asset differs from checked-out source");
  const performance = await request("/api/bootstrap", manager.token);
  const rows = runAttribution(servedScript, {
    ...performance.data, candidates: [owned], interviews: [], placements: [],
    requirementSubmissions: performance.data.requirementSubmissions.filter(row => row.jobId === id)
  }, id);
  assert.equal(rows.find(row => row.name === a.user.name)?.submitted, 1);
  assert.equal(rows.find(row => row.name === b.user.name)?.submitted ?? 0, 0);
  console.log("PASS candidate access and ownership, concurrent duplicate prevention and recruiter performance attribution");

  const closure = await setStatus(manager, "CLOSED", 200);
  assert.equal(closure.data.job.status, "CLOSED");
  for (const [index, actor] of [a, b].entries()) {
    for (let attempt = 0; attempt < 4; attempt++) {
      await updates[index]();
      if ((await listJobs(actor)).some(row => row.id === id && row.status === "CLOSED")) break;
      assert.ok(attempt < 3, "Closure status did not reach the live client");
    }
  }
  assert.equal((await requestSubmission(a.token)).status, 409);
  console.log("PASS live closure and rejection of new submissions on closed requirements");
} finally {
  streams.abort();
  let cleanupFailed = false;
  async function clean(action) {
    try { await action(); } catch (error) { cleanupFailed = true; console.error(error.message); }
  }
  for (const profile of created) {
    const path = "/api/candidates/" + profile.id;
    await clean(() => request(path + "/delete", admin.token, { method: "POST", body: { confirmationToken: "DELETE" } }));
    await clean(() => request(path, admin.token, { method: "DELETE", body: { confirmationName: profile.name } }));
  }
  if (id) await clean(() => request(jobPath(), admin.token, { method: "DELETE", body: { confirmation: title } }));
  if (usersCreated) await clean(() => syncUsers(accounts.map(account => ({ ...account, status: "Archived", archivedAt: new Date().toISOString() }))));
  for (const actor of [...auth, ...(admin ? [admin] : [])]) await clean(() => request("/api/auth/logout", actor.token, { method: "POST" }));
  assert.ok(!cleanupFailed, "One or more synthetic verification fixtures need cleanup");
  if (usersCreated) console.log("Verification profiles and requirement removed, temporary accounts archived and sessions revoked");
}
