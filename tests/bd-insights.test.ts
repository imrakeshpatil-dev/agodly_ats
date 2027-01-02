import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync("public/bd-insights.js", "utf8");
const now = Date.parse("2027-01-02T12:00:00Z");
const ago = (hours: number) => new Date(now - hours * 3600000).toISOString();
const { account, overview, delivery, analytics } = runInNewContext(script + "\nglobalThis.AgodlyBDInsights", {
  Date: class extends Date { static now() { return now; } }
});
const settings = { submissionHours: 24, feedbackHours: 48, dormantDays: 30 };
const client = { id: "a", name: "ACME <img>", clientId: "clientA", stage: "Client onboarded" };
const role = { id: "j", accountId: client.id, title: "Java <script>", status: "ACTIVE", openedAt: ago(24),
  openings: 2, joins: 0, submissions: 0, requiredSkills: ["SQL", " sql ", "Java"] };
const prior = { ...role, id: "prior", openedAt: ago(800), status: "CLOSED", requiredSkills: ["sql", "Python"] };
const data = { settings, accounts: [client], requirements: [prior, role] };

test("BD opportunities classify approved repeat demand across periods while keeping the displayed evidence filtered", () => {
  const rows = { accounts: [client], jobs: [role] };
  const html = overview(rows, data);
  assert.match(html, /Repeat business opportunities/);
  assert.match(html, /1 additional role/);
  assert.match(html, /Resolve delivery delays first/);
  assert.match(html, /data-bd="account" data-key="a"/);
  assert.doesNotMatch(html, /<img>|Python|2 roles/);
  assert.equal(overview({ ...rows, accounts: [] }, data), "");
  assert.equal(overview({ ...rows, accounts: [{ ...client, stage: "Lost" }] }, data), "");
  assert.equal(overview({ ...rows, jobs: [prior] }, data), "", "Later demand cannot turn the original request into a repeat");
  for (const invalid of [{ status: "DRAFT" }, { status: "UNLINKED" }, { countsAsDemand: false }, { accountId: "b" }]) {
    assert.equal(overview(rows, { ...data, requirements: [role, { ...prior, ...invalid }] }), "");
  }
  const full = overview({ ...rows, jobs: [role, prior] }, data);
  assert.match(full, /SQL in 2 of 2 roles/);
  const idle = { ...prior, id: "idle", openedAt: ago(720) };
  assert.match(overview({ ...rows, jobs: [idle, prior] }, { ...data, requirements: [idle, prior] }), /Revisit demand/);
});

test("BD client history normalises repeated skills once per role, isolates accounts and opens the right next step", () => {
  const history = [prior, { ...role, submissions: 1 }, { ...role, accountId: "b", requiredSkills: ["Hidden"] },
    { ...role, status: "DRAFT" }, { ...role, openedAt: ago(-1) }];
  const html = account(client, history, settings);
  assert.match(html, /2 requirements/);
  assert.match(html, /SQL \(2\)/);
  assert.match(html, /Java &lt;script&gt;/);
  assert.match(html, /data-bd="task" data-key="a"/);
  assert.doesNotMatch(html, /<script>|Hidden/);
  assert.doesNotMatch(account({ ...client, stage: "Lost" }, history, settings), /Plan a follow-up/);
  const urgent = account(client, [role, prior], settings);
  assert.match(urgent, /Check the shortlist with recruiting/);
  assert.doesNotMatch(urgent, /Plan a follow-up/);
  assert.equal(account(client, [], settings), "");
});

test("BD delivery uses configured clocks on active unfilled roles only and links to matching requirements", () => {
  const pending = { ...role, id: "f", openedAt: ago(100), firstSubmissionAt: ago(50), pendingSince: ago(48) };
  const html = delivery([role, pending], data);
  assert.match(html, /2 requirements/);
  assert.match(html, /No submission · 24h/);
  assert.match(html, /Feedback pending · 48h/);
  assert.match(html, /data-bd="job" data-key="f"/);
  assert.doesNotMatch(html, /<img>|<script>/);
  assert.equal(delivery([role, pending], { ...data, settings: { submissionHours: 25, feedbackHours: 49 } }), "");
  const skipped = [{ joins: 2 }, { closedAt: ago(1) }, { status: "ON_HOLD" }, { status: "CLOSED" },
    { status: "DRAFT" }, { openedAt: null, createdAt: ago(200) }, { submissions: 1 }, { openedAt: ago(23.99) }];
  assert.equal(delivery(skipped.map(fields => ({ ...role, ...fields })), data), "");
  const multiple = delivery([{ ...role, openedAt: ago(90), pendingSince: ago(62) }], data);
  assert.match(multiple, /1 requirement</);
  assert.match(multiple, /No submission · 90h \/ Feedback pending · 62h/);
});

test("BD delivery surfaces the most overdue records, with a drill-down containing every flagged job exactly once", () => {
  const ids: string[] = [];
  const html = delivery([30, 50, 35, 25, 4].map(h => ({ ...role, openedAt: ago(h), id: String(h) })), data,
    (_label: string, type: string, jobs: typeof role[]) => {
      assert.equal(type, "delivery");
      jobs.forEach(j => ids.push(j.id));
      return "data-bd=\"detail\"";
    });
  assert.deepEqual(ids, ["50", "35", "30", "25"]);
  assert.match(html, /View all 4/);
  assert.doesNotMatch(html, /data-key="25"/);
});

test("BD report patterns use only selected evidence, group equivalent reasons and compare prior losses without disclosing prior records", () => {
  const losses = ["Terms   changed.", " terms changed ", "Reason unavailable", "Terms pending"].map(reason => ({ reason }));
  const jobs = [{ repeat: true, accountId: "a", skills: ["SQL", "sql"] },
    { repeat: true, accountId: "b", skills: ["sql"] }, { repeat: false, accountId: "c", skills: ["Private"] }];
  const details: number[] = [];
  const drill = (_title: string, rows: unknown[], text: string) => { details.push(rows.length); return text; };
  const html = analytics(jobs, losses, drill, [{ reason: "Terms changed" }, { reason: "Earlier loss" }]);
  assert.match(html, /2 roles from 2 clients/);
  assert.match(html, /SQL appears in 2 repeat roles/);
  assert.match(html, /2 of 3 with a known reason · 1 in the prior period/);
  assert.match(html, /Missing loss reasons/);
  assert.doesNotMatch(html, /Private|Earlier loss/);
  assert.deepEqual(details, [2, 2, 1]);
  assert.equal(analytics([], [], drill), "");
  const single = analytics([], [{ reason: "<img onerror=alert(1)>" }], drill);
  assert.match(single, /&lt;img/);
  assert.doesNotMatch(single, /<img|prior period|Recurring/);
  assert.doesNotMatch(script, /fetch\(|localStorage|sessionStorage|\.contacts|\.events/);
});

test("Related loss descriptions group by a single explicit theme and preserve all original evidence", () => {
  const reasons = ["Above budget", "Rates too high", "Paused", "Hiring freeze", "Competitor won", "Client chose another vendor", "N/A", "Not known"];
  const losses = reasons.map(reason => ({ reason }));
  const rows = new Map<string, string[]>();
  const html = analytics([], losses, (title: string, items: typeof losses, text: string) => {
    rows.set(title, Array.from(items, i => i.reason));
    return text;
  }, [{ reason: "Cost mismatch" }, { reason: "Over budget" }, { reason: "n/a" }]);
  assert.match(html, /Recurring loss · Grouped by wording/);
  assert.match(html, /2 of 6 with a known reason · 2 in the prior period/);
  assert.deepEqual(rows.get("Price or budget"), reasons.slice(0, 2));
  assert.deepEqual(rows.get("Deferred or paused"), reasons.slice(2, 4));
  assert.deepEqual(rows.get("Vendor competition"), reasons.slice(4, 6));
  assert.deepEqual(rows.get("2 records"), reasons.slice(6));
});

test("Ambiguous and negated explanations stay literal, unknown reasons do not manufacture a trend", () => {
  const drill = (_title: string, _items: unknown[], text: string) => text;
  for (const reason of ["Not a hiring freeze", "Budget approved", "No budget issue", "No budget concerns", "Client chose another vendor due to high prices and budget cuts", "Perhaps deferred"]) {
    const html = analytics([], [{ reason }, { reason }], drill);
    assert.match(html, /Literal reason/);
    assert.ok(html.includes(reason));
    assert.doesNotMatch(html, /Grouped by wording/);
  }
  const html = analytics([], [{ reason: "n/a" }, { reason: "Unknown" }, { reason: "-" }], drill);
  assert.match(html, /Missing loss reasons/);
  assert.doesNotMatch(html, /Recurring|known reason|prior period/);
});

test("Analytics scope for opportunity evidence includes only selected dates, accounts and historical owners", () => {
  const source = readFileSync("public/bd-analytics.js", "utf8");
  const { index, period, summary } = runInNewContext(source.replace(
    "window.AgodlyBDAnalytics =", "return { index, period, summary }; window.AgodlyBDAnalytics ="
  ));
  const end = "2027-01-02";
  const local = { ...client, ownerId: "current" };
  const accounts = [local, { ...local, id: "b" }];
  const users = [{ id: "current", name: "Current" }, { id: "former", name: "Former" }];
  const event = { kind: "Stage", toStage: "Lost", ownerId: "former", accountId: "a", createdAt: ago(1), lostReason: "Paused" };
  const events = [event, { ...event, ownerId: "current", lostReason: "New owner" }, { ...event, accountId: "b", lostReason: "Other company" },
    { ...event, createdAt: "2026-12-01", lostReason: "On hold" }, { ...event, createdAt: "2026-12-04", lostReason: "Postponed" }];
  const requirements = [{ ...prior, ownerId: "current" }, { ...role, ownerId: "former" }, { ...role, id: "later", ownerId: "current" }];
  const scoped = index({ users, accounts, requirements, settings, events }, { end, account: "a", owner: "former" });
  const selected = summary(scoped, "month", period("month", end, end));
  const priorLosses = scoped.lost.filter((e: {date: string}) => e.date >= selected.prior.start && e.date <= selected.prior.end);
  const html = analytics(selected.jobs, selected.lost, (_title: string, rows: {owner: string, accountId: string}[], text: string) => {
    assert.equal(rows.length, 1);
    assert.equal(rows[0].owner, "former");
    assert.equal(rows[0].accountId, "a");
    return text;
  }, priorLosses);
  assert.match(html, /1 role from 1 client/);
  assert.match(html, /Deferred or paused/);
  assert.match(html, /1 of 1 with a known reason · 1 in the prior period/);
  assert.doesNotMatch(html, /Other company|New owner/);
});
