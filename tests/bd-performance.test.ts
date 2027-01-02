import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import type { Prisma } from "@prisma/client";
import { bdPerformance } from "../lib/server/services/bd-performance";

const md = { id: "md", name: "Director", role: "Managing Director" };
const lead = { id: "lead", name: "Team lead", role: "BD Manager" };
const a = { id: "a", name: "Member A", role: "BD Executive" };
const b = { id: "b", name: "Member B", role: "BD Executive" };
const empty = { accounts: [], tasks: [], requirements: [], events: [] };
const director = { ...empty, users: [a,b,lead,md], canAssign: true, canConfigure: true };
const manager = { ...empty, users: [a,lead], canAssign: true, canConfigure: false };
const member = { ...empty, users: [a], canAssign: false, canConfigure: false };
const goals = { prospects: 10, meetings: 5, clients: 1, requirements: 2, closures: 1, reactivations: null };
const set = { action: "setTargets", ownerId: "a", period: "month", start: "2025-04-01", revision: 0, goals };
function mockTx() {
  let db: { key: string; value: unknown } | undefined;
  return {
    read: () => db,
    tx: { runtimeState: {
      async findUnique({ where }: { where: { key: string } }) {
        return db?.key === where.key ? structuredClone(db) : null;
      },
      async upsert({ create }: { create: { key: string; value: unknown } }) {
        db = structuredClone(create);
      }
    } } as unknown as Prisma.TransactionClient
  };
}

test("BD targets scope writes and reads, preserve full revisions and isolate each period", async () => {
  const { tx, read } = mockTx();
  assert.deepEqual((await bdPerformance(tx, a, member)).targets, []);
  assert.equal(read(), undefined);
  await assert.rejects(bdPerformance(tx, a, member, set), { statusCode: 403 });
  for (const ownerId of ["lead", "md", "b", "missing"]) {
    await assert.rejects(bdPerformance(tx, lead, manager, { ...set, ownerId }), { statusCode: 403 });
  }
  await assert.rejects(bdPerformance(tx, md, director, { ...set, ownerId: "nonmember" }), { statusCode: 403 });
  const target = (await bdPerformance(tx, lead, manager, set)).targets[0];
  assert.equal(target.revision, 1);
  await assert.rejects(bdPerformance(tx, md, director, set), { statusCode: 409 });
  await bdPerformance(tx, md, director, { ...set, goals: { ...goals, prospects: 11 }, revision: 1 });
  for (const period of ["quarter", "year"]) await bdPerformance(tx, md, director, { ...set, period });
  for (const ownerId of ["lead","md","b"]) await bdPerformance(tx, md, director, { ...set, ownerId });
  const personal = await bdPerformance(tx, a, member);
  assert.equal(personal.targets.length, 3);
  assert.ok(personal.targets.every(t => t.ownerId === "a"));
  assert.equal(personal.targets[0].goals.prospects, 11);
  assert.equal(personal.targets[0].revision, 2);
  assert.equal(personal.targets[1].goals.prospects, 10);
  assert.equal((await bdPerformance(tx, lead, manager)).targets.length, 4);
  assert.equal((await bdPerformance(tx, md, director)).targets.length, 6);
  assert.equal(read()?.key, "bd-targets:v1");
  const saved = read()?.value as { history: { updatedBy: string }[] };
  assert.equal(saved.history.length, 7);
  assert.deepEqual(saved.history.slice(0,2).map(h => h.updatedBy), ["lead","md"]);
  assert.doesNotMatch(JSON.stringify(personal), /history|updatedBy/);
});

test("BD rejects invalid periods, impossible or fractional targets and undeclared fields", async () => {
  const { tx, read } = mockTx();
  for (const change of [
    { start: "2025-02-29" }, { start: "2025-04-03" }, { start: "2025-02-01", period: "quarter" },
    { start: "2025-01-01", period: "year" }, { period: "week" }, { admin: true },
    { goals: { ...goals, sales: 1 } }, { revision: -1 }, { revision: 0.9 },
    ...[0, -1, 0.4, "5", 1000001].map(n => ({ goals: { ...goals, prospects: n } }))
  ]) await assert.rejects(bdPerformance(tx, md, director, { ...set, ...change }), { statusCode: 400 });
  assert.equal(read(), undefined);
  await bdPerformance(tx, md, director, { ...set, start: "2025-01-01", period: "quarter" });
});

test("BD event dates use India time, exclude pre-existing client assignments and retain original attribution", async () => {
  const { tx } = mockTx();
  const createdAt = "2025-03-31T18:29:59Z";
  const onboardedAt = "2025-03-31T18:30:00Z";
  const transferredAt = "2025-04-03T14:00:00Z";
  const old = { id: "client:old", clientId: "old", ownerId: "a", createdAt, onboardedAt };
  const accountId = "prospect";
  const account = { ...old, id: accountId, clientId: "new", ownerId: "b" };
  const meeting = { accountId, title: "Demo", kind: "Meeting", completedAt: onboardedAt };
  const activated = { accountId, ownerId: "a", title: "Developer", status: "ACTIVE", createdAt,
    openedAt: onboardedAt, joinDates: ["2025-04-12","2025-04-12"] };
  const stage = { accountId, kind: "Stage", ownerId: "b", createdAt: transferredAt, text: "Dormant → Business generated" };
  const data = {
    accounts: [account, old],
    events: [
      { accountId, kind: "Account created", createdAt, text: "Prospect identified", ownerId: "a" },
      { accountId, kind: "Owner", createdAt, text: "", ownerId: "a" },
      { accountId, kind: "Owner", createdAt: transferredAt, text: "", ownerId: "b", previousOwnerId: "a" },
      stage,
      { ...stage, text: "Dormant → Lost" }
    ],
    tasks: [meeting, { ...meeting, completedAt: null }, { ...meeting, kind: "Follow-up" }],
    requirements: [activated, ...["DRAFT","UNLINKED"].map(status => ({ ...activated, status })),
      { ...activated, ownerId: "" }, { ...activated, accountId: "out-of-scope" }]
  };
  const { achievements } = await bdPerformance(tx, md, { ...director, ...data });
  const rows = (kind: string) => achievements.filter(e => e.metric === kind).map(e => [e.day, e.ownerId]);
  assert.deepEqual(rows("prospects"), [["2025-03-31", "a"]]);
  for (const metric of ["meetings", "clients", "requirements"]) assert.deepEqual(rows(metric), [["2025-04-01","a"]]);
  assert.deepEqual(rows("closures"), [["2025-04-12","a"], ["2025-04-12","a"]]);
  assert.deepEqual(rows("reactivations"), [["2025-04-03","b"]]);
  const other = await bdPerformance(tx, b, { ...member, ...data, users: [b] });
  assert.deepEqual(other.achievements.map(e => e.metric), ["reactivations"]);
});

test("performance cards follow April–March FY boundaries and score each individual goal separately", async () => {
  const js = await readFile("public/bd-performance.js", "utf8");
  const context = { window: {} as Record<string, any> };
  runInNewContext(js.replace("{ mount, unmount, reset: unmount, overview }", "{ range, report, overview }"), context);
  const { range, report, overview } = context.window.AgodlyBDPerformance;
  assert.equal(range("year", "2025-03-31").start, "2024-04-01");
  assert.equal(range("quarter", "2025-03-31").label, "Q4 · FY 2024–25");
  assert.equal(range("quarter", "2025-04-01").label, "Q1 · FY 2025–26");
  assert.equal(range("quarter", "2025-09-01").end, "2025-09-30");
  assert.equal(range("quarter", "2025-12-31").start, "2025-10-01");
  assert.equal(range("month", "2024-02-03").end, "2024-02-29");
  const day = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date());
  const dates = range("month", day);
  const record = { metric: "reactivations", ownerId: "a", accountId: "example", day };
  const data = {
    users: [a,b], achievements: [record, record, { ...record, accountId: "second" }, { ...record, day: dates.next, ownerId: "b" }],
    targets: ["a","b"].map(ownerId => ({ ownerId, period: "month", start: dates.start, goals: { reactivations: 1 } }))
  };
  assert.equal(report(data, dates).byMetric.reactivations.rows.length, 2);
  assert.equal(report(data, dates, "a").value, "100%");
  assert.equal(report(data, dates, "b").value, "0%");
  assert.equal(overview(data).value, "50%");
  const onlyB = { ...data, targets: [data.targets[1]] };
  assert.equal(report(onlyB, dates).byMetric.reactivations.rows.length, 2);
  assert.equal(report(onlyB, dates).byMetric.reactivations.planned, 0);
  assert.equal(report(onlyB, dates).byMetric.reactivations.goal, 1);
  assert.equal(overview(onlyB).value, "0%");
  assert.equal(overview({ ...data, targets: [] }).value, "—");
});
