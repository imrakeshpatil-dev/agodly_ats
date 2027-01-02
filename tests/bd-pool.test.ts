import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";
import type { Prisma } from "@prisma/client";
import { bdPool } from "../lib/server/services/bd-pool";

test("BD pool checks job scope and returns only privacy-banded skill and availability signals", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "bd-pool-"));
  const filename = path.join(directory, "mock.sqlite");
  Object.assign(process.env, { DATABASE_URL: "file:" + filename, AGODLY_DATA_DIR: directory, AI_PROVIDER: "disabled" });
  const sqlite = new Database(filename);
  for (const entry of (await readdir("prisma/migrations", { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) sqlite.exec(await readFile(path.join("prisma/migrations", entry.name, "migration.sql"), "utf8"));
  }
  sqlite.close();
  const { prisma } = await import("../lib/server/services/prisma.service");
  t.after(async () => {
    await prisma.$disconnect();
    await rm(directory, { recursive: true, force: true });
  });
  const network = t.mock.method(globalThis, "fetch", async () => { throw Error("No external requests"); });
  const read = (id = "job", client = "c") => prisma.$transaction(tx => bdPool(tx, id, client));
  await prisma.client.createMany({ data: [{ id: "c", name: "Client" }, { id: "other", name: "Other" }] });
  const job = { id: "job", clientId: "c", title: "Oracle Fusion Developer", status: "ACTIVE",
    jdText: "Mandatory: OIC.\nPreferred: Java\nPrivate address", requiredSkills: ["Oracle Fusion"], minExperience: 5 };
  await prisma.job.createMany({ data: [
    job, { ...job, id: "closed", status: "CLOSED" }, { ...job, id: "archived", archivedAt: new Date() },
    { ...job, id: "draft", status: "DRAFT", requiredSkills: [], jdText: "Must have OIC", title: "Engineer" },
    { ...job, id: "empty", requiredSkills: [], jdText: "Python preferred", title: "Consultant" },
    { ...job, id: "extracted", requiredSkills: [], minExperience: null, jdText: "Skills: JavaScript\nExperience: 6–8 years", title: "Engineer" },
    { ...job, id: "java", requiredSkills: ["Java"], jdText: "", title: "Engineer" }
  ] });
  for (const [id, client] of [["job", "other"], ["missing", "c"], ["archived", "c"], ["closed", "c"], ["job", ""]]) {
    await assert.rejects(read(id, client), { statusCode: 404 });
  }
  assert.equal((await read()).band, "Not assessed");
  assert.equal((await read("empty")).skillCount, 0);
  const write = async (rows: Prisma.InputJsonObject[]) => {
    const value = { candidates: rows };
    await prisma.runtimeState.upsert({ where: { key: "candidate-store" }, create: { key: "candidate-store", value }, update: { value } });
  };
  const iso = (delta = 0) => new Date(Date.now() + delta * 86400000).toISOString();
  const base = { name: "Private identity", email: "private@example.org", status: "ACTIVE", stage: "Pool",
    skills: ["Oracle Fusion", "Oracle Integration Cloud", "JavaScript"], experienceYears: 5,
    parsedData: { terms: { confirmedAt: iso(), availability: "Immediate" }, resumeText: "Secret CV", commercial: { contractRate: 971432 } } };
  const eligible = Array.from({ length: 25 }, (_, n) => ({ ...base, id: "person-" + n }));
  await write([]);
  const empty = await read();
  assert.equal(empty.band, "0–4");
  assert.deepEqual(Object.keys(empty).sort(), ["band", "basis", "confirmedBand", "nextStep", "skillCount"]);
  assert.equal(empty.skillCount, 2);
  await write(eligible.slice(0, 4));
  assert.deepEqual(await read(), empty);
  await write(eligible.slice(0, 5));
  const result = await read();
  assert.deepEqual([result.band, result.confirmedBand], ["5–9", "5–9"]);
  assert.doesNotMatch(JSON.stringify(result), /Private|Secret|example|971432|person-|terms|@/i);
  assert.equal((await read("java")).band, "0–4", "JavaScript must not count as Java");
  assert.equal((await read("extracted")).skillCount, 1);
  assert.equal((await read("extracted")).band, "0–4", "minimum from a labelled JD field");
  await write(eligible.map(item => ({ ...item, experienceYears: 6 })));
  assert.equal((await read("extracted")).band, "25+");
  await write(eligible);
  assert.equal((await read("draft")).band, "25+");
  await write(eligible.map(item => ({ ...item, skills: ["OIC"] })));
  assert.deepEqual(await read(), empty, "one skill of two is insufficient");

  const excluded = [{ deletedAt: iso() }, { mergedInto: "person-0" }, { status: "DUPLICATE_PENDING" },
    { status: "DELETED" }, { status: "IGNORED" }, { status: "MERGED" }, { experienceYears: 4.5 },
    { experienceYears: null }, { stage: "Dropped" }, { stage: "Onboarded" }, { stage: "On Hold" },
    { stage: "Offer" }, { parsedData: { tracking: { trackingStatus: "Rejected" } } },
    { parsedData: { availability: "Not available" } }, { parsedData: { terms: { availability: "Unavailable" } } },
    { parsedData: { submissions: [{ jobId: "job" }] } }, { parsedData: { stageHistory: [{ jobId: "job", newStage: "Submitted" }] } }
  ].map((data, index) => ({ ...base, ...data, id: "excluded-" + index }));
  await write([...eligible.slice(0, 4), ...excluded]);
  assert.deepEqual(await read(), empty, "ineligible rows do not change the band");
  const unconfirmed = [
    { terms: { availability: "60 days", confirmedAt: iso() } }, { terms: { availability: "Unknown", confirmedAt: iso() } },
    { terms: { availability: "Immediate", confirmedAt: iso(-31) } }, { terms: { availability: "Immediate", confirmedAt: iso(1) } },
    { terms: { availability: "Immediate" } }, { availabilityVerified: false, terms: base.parsedData.terms }
  ].map((parsedData, n) => ({ ...base, id: "unconfirmed-" + n, parsedData }));
  await write([...eligible.slice(0, 4), ...unconfirmed]);
  const partial = await read();
  assert.deepEqual([partial.band, partial.confirmedBand], ["10–24", "0–4"]);
  const rows = [...eligible.slice(0, 6), { id: "merged", status: "MERGED", mergedInto: "person-0" }];
  await write(rows);
  await prisma.requirementSubmission.createMany({ data: ["person-1", "merged"].map(candidateId => ({
    jobId: "job", candidateId, submittedByName: "Private recruiter", submittedByUserId: "r"
  })) });
  assert.deepEqual(await read(), empty);
  assert.equal((await read("draft")).band, "5–9");
  assert.deepEqual((await prisma.runtimeState.findUnique({ where: { key: "candidate-store" } }))?.value, { candidates: rows });
  assert.equal(await prisma.requirementSubmission.count(), 2);
  assert.equal(network.mock.callCount(), 0);
});
