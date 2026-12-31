import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

test("Recruiters can attach an original only to an existing profile in their missing-CV queue", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "ats-missing-cvs-"));
  Object.assign(process.env, {
    DATABASE_URL: "file:" + path.join(directory, "test.sqlite"),
    AGODLY_DATA_DIR: directory,
    AGODLY_CV_DRIVE_ENABLED: "true",
    AGODLY_CV_DRIVE_FOLDER_ID: "test_folder",
    AGODLY_CV_DRIVE_GRANT_PATH: "",
    AGODLY_MOCK_INGESTION: "false",
    AUTH_TOKEN_SECRET: "test-only-synthetic-signing-secret-12345",
    AI_PROVIDER: "disabled"
  });
  const network = t.mock.method(globalThis, "fetch", async () => { throw Error("No external requests in tests"); });
  const { prisma } = await import("../lib/server/services/prisma.service");
  const { authService } = await import("../lib/server/services/auth.service");
  const { hashPassword } = await import("../lib/server/utils/password");
  const { syntheticPdf } = await import("../lib/server/services/ingestion/mock-source");
  const { GET } = await import("../app/api/candidates/missing-cvs/route");
  const { PUT } = await import("../app/api/candidates/[id]/resume/route");
  const backup = await import("../lib/server/services/drive/cv-backup");
  const { restoreOriginal } = backup;
  t.after(async () => { await prisma.$disconnect(); await rm(directory, { recursive: true, force: true }); });
  const ddl = (await readFile("prisma/migrations/0_init/migration.sql", "utf8")).match(/CREATE TABLE "RuntimeState" [^;]*;/)?.[0];
  assert.ok(ddl);
  await prisma.$executeRawUnsafe(ddl);
  const users = [
    { id: "recruiter-a", name: "Recruiter A", role: "Recruiter" },
    { id: "recruiter-b", name: "Recruiter B", role: "Recruiter" },
    { id: "viewer", name: "Viewer", role: "Viewer" },
    { id: "same-name", name: "Ambiguous", role: "Recruiter" },
    { id: "other-same-name", name: "Ambiguous", role: "Recruiter" }
  ].map(user => ({ ...user, email: user.id + "@agodly.com", status: "Active", passwordHash: hashPassword("synthetic-password") }));
  const baseline = { id: "assigned-a", name: "Manual Name", stage: "Interview", status: "ACTIVE", ownerUserId: "recruiter-b",
    uploadedByUserId: "recruiter-b", assignedRecruiterId: "recruiter-a", recruiter: "Recruiter A", resumeUrl: "",
    currentRole: "Data Engineer", currentCompany: "Example", location: "Pune", phone: "private phone", email: "private@example.test",
    parsedData: { notes: ["Retain note"], uploadFileName: "candidates.csv" }, futureField: "Keep legacy content" };
  const candidates = [
    baseline,
    { ...baseline, id: "assigned-b", assignedRecruiterId: "recruiter-b", ownerUserId: "recruiter-a" },
    { ...baseline, id: "legacy", assignedRecruiterId: null, ownerUserId: null, uploadedByUserId: null },
    { ...baseline, id: "ambiguous", assignedRecruiterId: null, ownerUserId: null, uploadedByUserId: null, recruiter: "Ambiguous" },
    { ...baseline, id: "deleted", status: "DELETED" },
    { ...baseline, id: "merged", mergedInto: baseline.id },
    { ...baseline, id: "existing", resumeUrl: "data/resumes/existing.pdf" },
    { ...baseline, id: "old-version", parsedData: { resumeVersions: [{ storedFileName: "legacy.pdf" }] } }
  ];
  await prisma.runtimeState.createMany({ data: [
    { key: "app-state", value: { users } }, { key: "candidate-store", value: { candidates, audit: "retain metadata" } }
  ] });
  const tokens = await Promise.all(users.slice(0, 4).map(async user => (await authService.login(user.email, "synthetic-password"))?.token));
  assert.ok(tokens.every(Boolean));
  const requestList = (index: number) => GET(new Request("http://localhost/api/candidates/missing-cvs", {
    headers: { Authorization: "Bearer " + tokens[index] }
  }));
  assert.equal((await GET(new Request("http://localhost/api/candidates/missing-cvs"))).status, 401);
  assert.equal((await requestList(2)).status, 403);
  const scope = await requestList(0);
  assert.equal(scope.headers.get("Cache-Control"), "private, no-store");
  const list = (await scope.json()).candidates;
  assert.deepEqual(list.map((row: { id: string }) => row.id), ["assigned-a", "legacy"]);
  assert.deepEqual(Object.keys(list[0]).sort(), ["currentCompany", "currentRole", "id", "location", "name"]);
  assert.deepEqual((await (await requestList(1)).json()).candidates.map((row: { id: string }) => row.id), ["assigned-b"]);
  assert.deepEqual((await (await requestList(3)).json()).candidates, []);

  const cv = syntheticPdf(["Example Candidate", "Data Engineer at Example", "Built data pipelines with Python and PostgreSQL."]);
  const upload = (index: number, id: string, bytes: Buffer = cv) => {
    const form = new FormData();
    form.append("resume", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), "candidate.pdf");
    form.append("missingOnly", "true");
    return PUT(new Request("http://localhost/api/candidates/" + id + "/resume", {
      method: "PUT", headers: { Authorization: "Bearer " + tokens[index] }, body: form
    }), { params: { id } });
  };
  assert.equal((await upload(1, baseline.id)).status, 404);
  assert.equal((await upload(0, "assigned-b")).status, 404);
  assert.equal((await upload(0, "existing")).status, 409);
  assert.equal((await upload(0, "old-version")).status, 409);
  assert.equal((await upload(0, baseline.id, Buffer.from("not a PDF"))).status, 400);

  const raced = await Promise.all([upload(0, baseline.id), upload(0, baseline.id)]);
  assert.deepEqual(raced.map(response => response.status).sort(), [200, 409]);
  assert.equal((await upload(0, baseline.id)).status, 409);
  const row = await prisma.runtimeState.findUniqueOrThrow({ where: { key: "candidate-store" } });
  const pool = row.value as unknown as { audit: string; candidates: Array<typeof baseline & {
    parsedData: { notes: string[]; resumeText: string; originalResume: { storedFileName: string }; resumeVersions: unknown[] }
  }> };
  assert.equal(pool.audit, "retain metadata");
  assert.deepEqual(pool.candidates.slice(1), candidates.slice(1));
  const saved = pool.candidates[0];
  for (const [key, value] of Object.entries(baseline)) {
    if (key !== "resumeUrl" && key !== "parsedData") assert.deepEqual(saved[key as keyof typeof saved], value);
  }
  assert.deepEqual(saved.parsedData.notes, baseline.parsedData.notes);
  assert.match(saved.parsedData.resumeText, /PostgreSQL/);
  assert.equal(saved.parsedData.resumeVersions.length, 1);
  assert.deepEqual(await readdir(path.join(directory, "resumes")), [saved.parsedData.originalResume.storedFileName]);
  assert.equal(await prisma.runtimeState.count({ where: { key: { startsWith: "cv-backup:v1:" } } }), 1);
  assert.deepEqual(await restoreOriginal(saved.id, saved.parsedData.originalResume.storedFileName), cv);
  assert.deepEqual((await (await requestList(0)).json()).candidates.map((item: { id: string }) => item.id), ["legacy"]);
  assert.equal(network.mock.callCount(), 0);
});
