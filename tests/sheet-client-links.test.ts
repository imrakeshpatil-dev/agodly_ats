import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

const client = { id: "alpha-client", name: "Alpha Beta Company" };
const alternate = { id: "second-client", name: "Another Company" };
const draftIds = ["SYN-1", "SYN-2", "SYN-3", "SYN-4"];
const link = { alias: "ABC", clientName: client.name, draftIds };
const row = (id: string, name = link.alias, role = "Engineer " + id) => [
  id, name, role, "Terraform", "C2C", "High", "Source recruiter", "15 Dec 2026", "17 Jan 2027",
  "1", "Open", "5+", "Day", "Remote", "1500", "INR/hour", "Synthetic requirement"
];

test("Sheet client aliases reuse existing records and only backfill the selected drafts once", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "sheet-client-links-"));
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
  const { reconcileSheet } = await import("../lib/server/services/requirement-intake/sheet-sync");
  const { installSheetClientLink, verifySheetClientLinks } = await import("../lib/server/services/requirement-intake/sheet-client-links");

  const setDirectory = (clients: typeof client[]) => prisma.runtimeState.upsert({
    where: { key: "app-state" }, create: { key: "app-state", value: { clients } }, update: { value: { clients } }
  });
  const source = (reqId: string) => prisma.requirementSheetSource.findUniqueOrThrow({
    where: { reqId }, include: { job: true }
  });
  const jobs = () => prisma.job.findMany({ orderBy: { id: "asc" } });
  const clients = () => prisma.client.findMany({ orderBy: { id: "asc" } });
  await setDirectory([client, alternate]);
  await prisma.client.createMany({ data: [client, alternate] });
  const rows = [...draftIds.map(id => row(id)), row("EXCLUDED"), row("OTHER", "Unrelated")];
  assert.equal((await reconcileSheet(rows)).created, rows.length);
  const original = await jobs();
  const directoryBefore = await clients();
  const fourth = (await source(draftIds[3])).job!;
  const candidate = await prisma.candidate.create({
    data: { name: "Synthetic candidate", ownerUserId: "owner", assignedRecruiterId: "recruiter", jobId: fourth.id }
  });
  const auditsBefore = await prisma.jobAudit.count();

  await t.test("missing or ambiguous client names never create a new client or register a mapping", async () => {
    await assert.rejects(installSheetClientLink({ ...link, clientName: "Missing" }));
    const duplicate = { id: "another-alpha", name: "  ALPHA  Beta Company " };
    await setDirectory([client, alternate, duplicate]);
    await prisma.client.create({ data: duplicate });
    await assert.rejects(installSheetClientLink(link));
    await prisma.client.delete({ where: { id: duplicate.id } });
    await setDirectory([client, alternate]);
    assert.equal((await verifySheetClientLinks()).links, 0);
    assert.deepEqual(await jobs(), original);
    assert.deepEqual(await clients(), directoryBefore);
  });

  await t.test("a conflicting selection or non-draft prevents the entire backfill and audit", async () => {
    for (const conflict of [{ clientId: alternate.id }, { status: "ACTIVE", approvedAt: new Date() }]) {
      await prisma.job.update({ where: { id: fourth.id }, data: conflict });
      const before = await jobs();
      await assert.rejects(installSheetClientLink(link));
      assert.deepEqual(await jobs(), before);
      assert.equal((await verifySheetClientLinks()).links, 0);
      assert.equal(await prisma.jobAudit.count(), auditsBefore);
      await prisma.job.update({ where: { id: fourth.id }, data: { clientId: null, status: "DRAFT", approvedAt: null } });
    }
  });

  await t.test("a missing, held or differently named source cannot substitute for a selected draft", async () => {
    for (const replacement of ["UNKNOWN", "OTHER"]) {
      await assert.rejects(installSheetClientLink({ ...link, draftIds: [...draftIds.slice(0, 3), replacement] }));
    }
    const held = rows.map(r => [...r]);
    held[3][10] = "On Hold";
    await reconcileSheet(held);
    await assert.rejects(installSheetClientLink(link));
    assert.equal((await verifySheetClientLinks()).links, 0);
    assert.equal(await prisma.jobAudit.count(), auditsBefore);
    assert.equal(await prisma.job.count({ where: { clientId: client.id } }), 0);
    await reconcileSheet(rows);
  });

  await t.test("a disputed client or duplicate ID cannot be treated as a harmless revision", async () => {
    const conflict = rows.map(r => [...r]);
    conflict[1][1] = "Other";
    for (const sourceRows of [conflict, [...rows, rows[1]]]) {
      await reconcileSheet(sourceRows);
      await assert.rejects(installSheetClientLink(link));
      assert.equal((await verifySheetClientLinks()).links, 0);
      assert.equal(await prisma.job.count({ where: { clientId: client.id } }), 0);
    }
    await reconcileSheet(rows);
  });

  await t.test("four drafts are linked and audited once while pending JD revisions stay flagged", async () => {
    rows[0][16] = "Revised notes for review";
    rows[3][16] = "New job description for review";
    await reconcileSheet(rows);
    const sourcesBefore = await prisma.requirementSheetSource.findMany({ orderBy: { reqId: "asc" } });
    assert.equal(sourcesBefore.filter(s => s.issue === "Review sheet changes").length, 2);
    assert.equal((await installSheetClientLink(link)).updated, 4);
    assert.deepEqual(await prisma.requirementSheetSource.findMany({ orderBy: { reqId: "asc" } }), sourcesBefore);
    assert.equal((await installSheetClientLink(link)).updated, 0);
    const report = await verifySheetClientLinks();
    assert.deepEqual([report.links, report.matched, report.expected], [1, 4, 4]);
    for (const id of draftIds) {
      const entry = await source(id);
      const job = entry.job!;
      assert.equal(job.clientId, client.id);
      assert.equal(job.status, "DRAFT");
      assert.equal(job.approvedAt, null);
      assert.equal(job.ownerUserId, null);
      assert.equal(job.assignedRecruiterId, null);
      assert.deepEqual(entry.latest, rows.find(r => r[0] === id));
      assert.equal(job.jdText, row(id)[16]);
      assert.equal(await prisma.jobAudit.count({ where: { jobId: job.id } }), 2);
    }
    assert.equal(await prisma.jobAudit.count(), auditsBefore + 4);
    assert.equal((await source("EXCLUDED")).job!.clientId, null);
    assert.equal((await source("OTHER")).job!.clientId, null);
    assert.equal(await prisma.job.count(), original.length);
    assert.deepEqual(await clients(), directoryBefore);
    assert.deepEqual(await prisma.candidate.findMany(), [candidate]);
  });

  await t.test("future rows accept only the whole alias and guard duplicate roles across both spellings", async () => {
    rows.push(row("FUTURE", "  aBc  ", "New engineer"), row("REPEAT", client.name, " NEW   ENGINEER "),
      row("PARTIAL", "ABC North"), row("FULL", client.name));
    assert.equal((await reconcileSheet(rows)).created, 3);
    assert.equal((await source("FUTURE")).job!.clientId, client.id);
    assert.equal((await source("FULL")).job!.clientId, client.id);
    assert.equal((await source("PARTIAL")).job!.clientId, null);
    assert.equal((await source("REPEAT")).jobId, null);
    assert.equal((await reconcileSheet([...rows].reverse())).created, 0);
    assert.deepEqual(await clients(), directoryBefore);
    assert.equal((await source("EXCLUDED")).job!.clientId, null);
  });

  await t.test("subsequent manager edits survive a repeated install and another poll", async () => {
    await prisma.job.update({ where: { id: fourth.id }, data: { clientId: alternate.id } });
    assert.equal((await installSheetClientLink(link)).updated, 0);
    await reconcileSheet(rows);
    assert.equal((await source(draftIds[3])).job!.clientId, alternate.id);
    assert.deepEqual(await clients(), directoryBefore);
  });

  await t.test("removing the mapped client never silently retargets an alias to a namesake", async () => {
    const replacement = { id: "replacement", name: client.name };
    await prisma.client.delete({ where: { id: client.id } });
    await prisma.client.create({ data: replacement });
    await setDirectory([replacement, alternate]);
    rows.push(row("STALE"));
    await reconcileSheet(rows);
    assert.equal((await source("STALE")).job?.clientId ?? null, null);
    assert.equal(await prisma.client.count(), 2);
    assert.deepEqual(await prisma.candidate.findMany(), [candidate]);
    assert.equal(network.mock.callCount(), 0);
  });
});
