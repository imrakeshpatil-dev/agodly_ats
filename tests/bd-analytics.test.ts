import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync("public/bd-analytics.js", "utf8");
const { day, period, previous, index, summary, report } = runInNewContext(script.replace(
  "window.AgodlyBDAnalytics =", "return { day, period, previous, index, summary, report }; window.AgodlyBDAnalytics ="
));
const user = { id: "bd-1", name: "Team member" };
const business = { id: "a", ownerId: user.id, clientId: "a1", name: "Example <script>", onboardedAt: "2026-03-31T18:30:00Z" };
const inherited = { ...business, id: "client:b", clientId: "b1", name: "Existing", onboardedAt: "2025-01-01" };
const created = { accountId: "a", kind: "Account created", ownerId: user.id, createdAt: business.onboardedAt, text: "Client onboarded" };
const job = {
  accountId: business.id, ownerId: user.id, title: "Engineer", createdAt: "2026-03-27", status: "ACTIVE",
  openedAt: "2026-04-02", openings: 2, joins: 3, jobType: "FTE", requiredSkills: ["SQL","sql", " React "],
  joinDates: ["2026-04-10", "2026-04-18", "2026-05-02"]
};
const snapshot = {
  accounts: [business, inherited], users: [user], settings: { dormantDays: 30 },
  events: [created], requirements: [
    { ...job, id: "prev", ownerId: "", openedAt: "2026-03-31", status: "CLOSED", joinDates: ["2026-04-03"] },
    { ...job, id: "current" },
    { ...job, id: "second", accountId: inherited.id, ownerId: "not-visible", jobType: "C2C", joinDates: [] },
    ...["DRAFT", "UNLINKED", "CANCELLED"].map(status => ({ ...job, id: status, status, openedAt: null, joinDates: [] })),
    { ...job, id: "invisible", accountId: "hidden" }
  ]
};

test("BD report ranges use IST days, Monday weeks, Q4 through March and like-for-like comparison windows", () => {
  assert.equal(day("2026-03-31T18:29:59Z"), "2026-03-31");
  assert.equal(day("2026-03-31T18:30:00Z"), "2026-04-01");
  assert.equal(day("2026-04-01"), "2026-04-01");
  const today = "2026-04-15";
  assert.equal(period("day", today, today).end, today);
  assert.equal(period("week", today, today).start, "2026-04-13");
  const q = period("quarter", today, today);
  assert.equal(q.title, "Q1 · FY 2026–27");
  assert.equal(previous("quarter", q).title, "Q4 · FY 2025–26");
  assert.equal(previous("quarter", q).end, "2026-01-15");
  assert.equal(period("year", "2026-03-31", today).start, "2025-04-01");
  assert.equal(period("year", "2026-03-31", today).end, "2026-03-31");
  assert.equal(period("year", today, today).start, "2026-04-01");
  assert.equal(previous("month", period("month", today, today)).end, "2026-03-15");
  assert.equal(previous("month", period("month", "2024-03-01", today)).end, "2024-02-29");
});

test("BD demand follows approval, with seats filled by cutoff separate from all successful joins", () => {
  const end = "2026-04-15";
  const source = index(snapshot, { end });
  const m = summary(source, "month", period("month", end, end));
  assert.equal(m.acquired.length, 1);
  assert.equal(m.jobs.length, 2);
  assert.equal(m.seats, 4);
  assert.equal(m.filled, 1);
  assert.equal(m.starts.length, 2);
  assert.equal(m.active.size, 2);
  assert.equal(m.jobs.filter((r: any) => r.repeat).length, 1);
  assert.equal(m.jobs.find((r: any) => r.owner === user.id).skills.length, 2);
  assert.equal(m.comparisons[0].growth, null, "March 31 is outside the matched prior window");
  const month = summary(index(snapshot, { end: "2026-04-30" }), "month", period("month", end, "2026-06-01"));
  assert.equal(month.comparisons[0].growth, 1);
  assert.equal(month.before.size, 1);
  assert.equal(month.retained.length, 1);
  assert.equal(month.filled, 2);
  assert.equal(month.starts.length, 3);
  assert.equal(index(snapshot, { end: "2026-05-31" }).jobs.find((r: any) => r.owner === user.id).filled, 2, "extra joins do not overfill seats");
});

test("BD ownership transfers keep historical demand distinct, unassigned and former credit never follows new ownership", () => {
  const filters = { end: "2026-04-30" };
  const personal = index(snapshot, { ...filters, owner: user.id });
  assert.equal(personal.jobs.length, 1);
  assert.equal(personal.jobs[0].repeat, true, "first demand predated this owner");
  assert.equal(index(snapshot, { ...filters, account: inherited.id }).jobs[0].owner, "_former");
  assert.equal(index(snapshot, { ...filters, owner: "_none" }).jobs.length, 1);
  assert.equal(index(snapshot, { ...filters, owner: "_former" }).acquired.length, 0);
  assert.equal(index(snapshot, { ...filters, account: "hidden" }).jobs.length, 0);
  assert.equal(index(snapshot, { end: "2026-05-02" }).inactive.length, 2, "30-day threshold is inclusive");
});

test("BD reports escape labels, attribute actual loss transitions only, print scoped metrics without personal data", () => {
  const stage = { ...created, kind: "Stage", createdAt: "2026-04-09", toStage: "Lost", lostReason: "Changed" };
  const data = {
    ...snapshot,
    accounts: [{ ...business, contacts: [{ name: "Hidden email", phone: "123456789" }] }, inherited],
    events: [created, stage, { ...stage, fromStage: "Lost", lostReason: "<img src=x>" }, { ...stage, kind: "Note", text: "Lost · Internal" }]
  };
  const filters = { unit: "month", account: business.id };
  const session = { data, filters };
  const html = report(session, "2026-04-15");
  assert.equal(index(data, { end: "2026-04-15" }).lost.length, 1);
  assert.match(html, /&lt;img src=x&gt;/);
  assert.match(html, /Example &lt;script&gt;/);
  assert.match(html, /Print report/);
  assert.match(html, /No comparison available/);
  assert.doesNotMatch(html, /<img |<script>|not-visible|Hidden email|123456789|Internal|C2C/);
  assert.doesNotMatch(script, /fetch\(|localStorage|sessionStorage/);
});
