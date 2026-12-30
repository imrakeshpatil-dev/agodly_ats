// Run in a disposable source copy after npm run release:check. Never target an existing server.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { existsSync, readdirSync, mkdtempSync, rmSync, cpSync, renameSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import Database from "better-sqlite3";

assert.ok(!readdirSync(".").some(p => /^\.env($|\.)/.test(p) && !p.endsWith(".example")), "Use a clean copy without environment files");
assert.ok(existsSync(".next/BUILD_ID"), "Build the disposable copy first");
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const scratch = mkdtempSync(path.join(tmpdir(), "ats-phase-f-"));
const env = {
  PATH: process.env.PATH, HOME: scratch, TMPDIR: scratch, CI: "1", NEXT_TELEMETRY_DISABLED: "1",
  AI_PROVIDER: "disabled", GOOGLE_DRIVE_DISCOVERY_ENABLED: "false", GOOGLE_DRIVE_INGESTION_ENABLED: "false",
  AI_EMAIL_SENDING_ENABLED: "false", AGODLY_MOCK_INGESTION: "true", GOOGLE_DRIVE_READ_ONLY: "true",
  AUTH_TOKEN_SECRET: randomBytes(40).toString("hex")
};
const exec = (args) => execFileSync(process.execPath, args, { env, encoding: "utf8", stdio: "pipe", timeout: 90000 });
let base, child, password, root, browser;
async function start(mode) {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  base = "http://127.0.0.1:" + port;
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next", mode, ...(mode === "dev" ? ["--webpack"] : []), "-H", "127.0.0.1", "-p", String(port)], {
    env: { ...env, CORS_ORIGIN: base, ADMIN_PASSWORD: randomBytes(24).toString("hex"),
      NODE_ENV: mode === "start" ? "production" : "development" },
    detached: true, stdio: ["ignore", "pipe", "pipe"]
  });
  let output = "";
  child.stdout.on("data", chunk => { output = (output + chunk).slice(-4096); });
  child.stderr.resume();
  for (let i=0; i<450 && child.exitCode === null; i++) {
    if (/Ready in/.test(output)) return;
    await delay(100);
  }
  throw Error("Local Next server failed to start in " + mode);
}
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode) return;
  const exited = once(child, "exit");
  process.kill(-child.pid, "SIGTERM");
  const timer = setTimeout(() => { try { process.kill(-child.pid, "SIGKILL"); } catch {} }, 10000);
  await exited;
  clearTimeout(timer);
  child = undefined;
}
const centre = "/agents/control-centre", inbox = "/agents/ingestion", match = "/agents/matching";
async function api(route, token, body, status = 200) {
  const res = await fetch(base + "/api" + route, {
    method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(60000),
    headers: { "Content-Type": "application/json", ...(token && {Authorization: "Bearer " + token}) },
    body: body && JSON.stringify(body)
  });
  assert.equal(res.status, status, route + " expected " + status + ", got " + res.status);
  if (route.startsWith("/agents/")) assert.match(res.headers.get("cache-control") || "", /private.*no-store/);
  if (status === 200 && route.endsWith("/resume")) return Buffer.from(await res.arrayBuffer());
  return res.json();
}
const login = async id => {
  const result = await api("/auth/login", null, { email: id + "@agodly.com", password });
  assert.equal(result.user.id, id);
  assert.ok(result.token);
  return result.token;
};
const director = "mock-exec", owner = "mock-recruiter-a", other = "mock-recruiter-b";
const query = "Find candidates with VBCS and OIC";
const failures = [];
async function checkLogout(token, stage) {
  const res = await fetch(base + "/api/candidates", {
    headers: { Authorization: "Bearer " + token }, redirect: "error", signal: AbortSignal.timeout(60000)
  });
  await res.body?.cancel();
  if (res.status === 401) console.log("PASS logout", stage);
  else {
    failures.push(stage);
    console.error("FAIL logout", stage, "expected 401, got", res.status);
  }
}
async function production() {
  await start("start");
  const { headers } = await fetch(base);
  const parser = await fetch(base + "/mammoth-script");
  assert.equal(parser.status, 200);
  assert.match(await parser.text(), /extractRawText/);
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.match(headers.get("content-security-policy") || "", /frame-ancestors 'none'/);
  assert.match(headers.get("strict-transport-security") || "", /max-age=31536000/);
  const token = await login(director);
  const second = await login(owner);
  const retained = await login(other);
  for (const [route, body] of [[centre], [inbox], [inbox, {action:"scan"}], [match, {query}]]) {
    await api(route, null, body, 401);
    await api(route, token, body, 404);
  }
  await api("/agents/drive/preview", token, undefined, 503);
  await Promise.all([token,second].map(t => api("/auth/logout", t, {})));
  await api("/candidates", retained);
  await checkLogout(token, "before production-mode restart");
  console.log("PASS production headers, authentication and disabled mock / Drive endpoints");
  await stop();
  await start("start");
  await checkLogout(token, "after production-mode restart");
  await checkLogout(second, "concurrent sign-out after production-mode restart");
  await api("/candidates", retained);
  await api("/candidates", await login(director));
  await stop();
}
const errors = [];
async function signIn(id, section) {
  const page = await browser.newPage({viewport: {width:1440, height:980}, serviceWorkers:"block"});
  page.setDefaultTimeout(40000);
  await page.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  page.on("pageerror", error => errors.push(error.name));
  page.on("dialog", d => d.accept());
  await page.goto(base);
  await page.locator("#loginEmail").fill(id + "@agodly.com");
  await page.locator("#loginPassword").fill(password);
  await page.locator("#loginSubmitBtn").click();
  await page.locator("[data-section=" + section + "]:visible").first().click();
  return page;
}
async function workflow() {
  const execToken = await login(director);
  const a = await login(owner), b = await login(other);
  await api(centre, a, undefined, 403);
  await api(inbox, b, {action:"preview"}, 403);
  await api(match, a, {query: "OPM\nRate: 180000"}, 403);
  await api(inbox, execToken, {action:"send-email"}, 400);
  const report = async () => (await api(centre, execToken)).data;
  const before = await report();
  assert.equal(before.counts.detected, 6);
  assert.equal(before.recruitment.poolSize, 20);
  browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || "chrome", headless:true});
  const page = await signIn(director, "ai-agents");
  const area = page.locator(".agents");
  const click = selector => area.locator(selector).first().click();
  await area.locator("[data-action=agent-refresh]:enabled").waitFor();
  await click("[data-uploader=mock-recruiter-a]");
  await click("[data-action=agent-preview]");
  await area.locator(".agent-preview").waitFor();
  assert.equal((await report()).counts.detected, 6);
  await click("[data-action=agent-sync]");
  await area.getByText(/All 8 files/).waitFor();
  const afterSync = await report();
  assert.equal(afterSync.counts.pending, 8);
  assert.equal(afterSync.recruitment.poolSize, 20);
  const file = (await api(inbox, execToken)).rows.find(r => r.fileName === "fusion.docx");
  assert.equal(file.uploaderId, owner);
  assert.equal(file.profile.name, "Avery Sample");
  assert.equal(file.classification, "NEW");
  await area.locator("[data-agent-filter=uploader]").selectOption("");
  await area.locator("[data-agent-filter=status]").selectOption("ready");
  const details = area.locator("details[data-mock-review]").filter({hasText:"Avery Sample"});
  await details.locator("summary").click();
  await details.locator("[data-action=mock-approve]").click();
  await area.getByText(/Candidate imported into/).waitFor();
  await area.locator("[data-action=agent-refresh]:enabled").waitFor();
  await api(inbox, execToken, {action:"approve",key:file.key,reviewId:file.reviewId},409);
  const approved = await report();
  assert.equal(approved.recruitment.poolSize, 21);
  assert.equal(approved.counts.imported, 1);
  assert.equal(approved.counts.pending, 7);
  await page.setViewportSize({width:390,height:844});
  for (const tab of ["overview","inbox","intelligence","search","log"]) {
    await click("nav [data-tab=" + tab + "]");
    assert.ok(await area.evaluate(n => n.scrollWidth <= n.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1), tab + " width");
  }
  console.log("PASS preview, sync, approval, repeated decision, counts and five mobile views");
  for (const id of [owner, other]) {
    const recruiter = await signIn(id, "jobs");
    const panel = recruiter.locator(".cv-search");
    await panel.locator("[data-cv-query]").fill(query);
    assert.equal(await recruiter.locator("[data-section=ai-agents]:visible").count(), 0);
    await panel.locator("[data-action=cv-search]").click();
    await panel.locator(".cv-summary").waitFor();
    assert.equal((await panel.locator("[data-cv-results]").textContent()).includes("Avery Sample"), id === owner);
  }
  assert.deepEqual(errors, []);
  await browser.close();
  browser = undefined;
  const records = (await api("/candidates?q=Avery", a)).data;
  assert.equal(records.total, 1);
  const candidate = records.rows[0];
  assert.equal(candidate.ownerUserId, owner);
  assert.equal(candidate.assignedRecruiterId, owner);
  assert.equal((await api("/candidates?q=Avery", b)).data.total, 0);
  const resume = "/candidates/" + candidate.id + "/resume";
  const original = await api(resume, a);
  assert.ok(original.length > 100);
  await api(resume, b, undefined, 404);
  const found = (await api(match, a, {query})).matches.find(r => r.id === candidate.id);
  assert.ok(found, "The approved CV must be a suitable match");
  assert.doesNotMatch(JSON.stringify(await api(match, b, {query})), /Avery Sample|avery@example\.test/);
  const access = (await report()).events.filter(e => e.group === "Access");
  for (const code of [200,404]) assert.ok(access.some(e => e.action === "CV download" && e.detail === "HTTP " + code));
  assert.ok(access.some(e => e.action === "CV matching" && e.detail === "HTTP 403"));
  const latencies = [];
  for (let round=0; round<8; round++) {
    await Promise.all([a,b,a,b,a,b].map(async token => {
      const start = performance.now();
      const results = await api(match, token, {query});
      latencies.push(performance.now()-start);
      assert.equal(results.matches.some(r => r.id === candidate.id), token === a);
      if (token === b) assert.doesNotMatch(JSON.stringify(results), /Avery Sample|avery@example\.test/);
    }));
  }
  latencies.sort((x,y)=>x-y);
  console.log("PASS 48 mock search requests, concurrency 6, ms p50 / p95", Math.round(latencies[23]), Math.round(latencies[45]));
  await api("/auth/logout", b, {});
  await api(centre, b, undefined, 401);
  await checkLogout(b, "before development restart");
  console.log("PASS recruiter search, original CV access, peer isolation and rate restrictions");
  return {resume, original, revoked:b, active:a};
}
async function recovered({resume, original, revoked, active}, stage) {
  await start("dev");
  await checkLogout(revoked, stage);
  await api("/candidates", active, undefined, stage === "after backup restore" ? 401 : 200);
  const token = await login(director);
  const preview = (await api(inbox, token, {action:"preview"})).preview;
  assert.equal(preview.added, 0);
  const sync = await api(inbox, token, {action:"sync",previewId:preview.previewId});
  assert.equal(sync.rows.length, 8);
  const report = (await api(centre, token)).data;
  assert.equal(report.counts.imported, 1);
  assert.equal(report.recruitment.poolSize, 21);
  for (const action of ["Search CVs","Approved and imported","Scanned"]) {
    assert.ok(report.events.some(e => e.action === action && e.actor && e.at), action);
  }
  const a = await login(owner);
  assert.equal((await api("/candidates?q=Avery", a)).data.total, 1);
  assert.ok(original.equals(await api(resume, a)), "Restored resume must match the original");
  console.log("PASS audit events, idempotent rescan and identical CV", stage);
  await stop();
}
function restore() {
  const db = path.join(root,"mock-ingestion.sqlite");
  const resumes = path.join(root,"resumes");
  const backup = path.join(root,"backups");
  exec(["scripts/backup-sqlite.mjs","--require-existing"]);
  const name = readdirSync(backup).find(n => n.endsWith(".sqlite"));
  assert.ok(name);
  cpSync(resumes, path.join(backup,"resumes"), {recursive:true});
  const originals = readdirSync(resumes);
  assert.equal(originals.length, 21);
  for (const suffix of ["","-wal","-shm"]) {
    if (existsSync(db+suffix)) renameSync(db+suffix, db+".prior"+suffix);
  }
  renameSync(resumes, resumes+".prior");
  cpSync(path.join(backup,name),db);
  cpSync(path.join(backup,"resumes"), resumes, {recursive:true});
  const copy = new Database(db, {readonly:true, fileMustExist:true});
  try { assert.equal(copy.pragma("integrity_check",{simple:true}),"ok"); }
  finally { copy.close(); }
  for (const file of originals) {
    assert.ok(readFileSync(path.join(resumes,file)).equals(readFileSync(path.join(resumes+".prior",file))));
  }
  console.log("PASS SQLite restore and separate recovery of all 21 synthetic documents");
}
try {
  const log = exec(["node_modules/tsx/dist/cli.mjs","scripts/mock-ingestion.ts","--agents","--prepare-only"]);
  password = log.match(/Temporary demo password: (\S+)/)?.[1];
  root = log.match(/Disposable test directory: (.+)/)?.[1];
  assert.ok(password && root && path.dirname(root) === scratch && path.basename(root).startsWith("agodly-cv-demo-"));
  Object.assign(env, { AGODLY_DATA_DIR:root, AGODLY_TMP_DIR:root, DATABASE_URL:"file:"+path.join(root,"mock-ingestion.sqlite") });
  await production();
  await start("dev");
  const state = await workflow();
  await stop();
  await recovered(state, "after development restart");
  restore();
  await recovered(state, "after backup restore");
  assert.equal(failures.length, 0, "Logout checks failed: " + failures.join(", "));
  console.log("PASS Phase H local browser and recovery checks");
} catch (error) {
  // Never print child output, login credentials, session tokens or CV contents.
  console.error(error.code === "ERR_ASSERTION" ? error.message : error.message.split("\n")[0].slice(0,160));
  console.error(error.stack?.split("\n").filter(line => line.includes("validate-agents.mjs")).join("\n"));
  process.exitCode = 1;
} finally {
  await browser?.close();
  await stop();
  rmSync(scratch,{recursive:true,force:true});
}
