import { randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { hashPassword } from "../lib/server/utils/password";

async function main() {
  const root = await mkdtemp(path.join(tmpdir(), "agodly-cv-demo-"));
  const password = randomBytes(12).toString("base64url");
  Object.assign(process.env, {
    NODE_ENV: "development", AGODLY_DATA_DIR: root, AGODLY_TMP_DIR: root,
    DATABASE_URL: "file:" + path.join(root, "mock-ingestion.sqlite"),
    AI_PROVIDER: "disabled", OPENAI_API_KEY: "", OPENROUTER_API_KEY: "",
    AGODLY_MOCK_INGESTION: "true", GOOGLE_DRIVE_DISCOVERY_ENABLED: "false",
    GOOGLE_DRIVE_INGESTION_ENABLED: "false", AI_EMAIL_SENDING_ENABLED: "false",
    AGODLY_DRIVE_CREDENTIALS_PATH: "", AGODLY_DRIVE_FOLDER_MAPPINGS: "",
    ADMIN_PASSWORD: "", AUTH_TOKEN_SECRET: randomBytes(32).toString("hex"),
    NEXT_TELEMETRY_DISABLED: "1"
  });
  const bin = (name: string) => path.resolve("node_modules/.bin", name);
  execFileSync(bin("prisma"), ["generate"], { stdio: "inherit" });
  execFileSync(process.execPath, ["scripts/ensure-sqlite-db.mjs"], { stdio: "inherit" });
  execFileSync(bin("prisma"), ["migrate", "deploy"], { stdio: "inherit" });
  const { prisma } = await import("../lib/server/services/prisma.service");
  const users = [
    { id: "mock-exec", name: "Demo Executive", role: "Managing Director" },
    { id: "mock-recruiter-a", name: "Demo Recruiter A", role: "Recruiter" },
    { id: "mock-recruiter-b", name: "Demo Recruiter B", role: "Recruiter" }
  ].map((user) => ({ ...user, email: user.id + "@agodly.com", status: "Active", passwordHash: hashPassword(password) }));
  const { matchingProfiles, demoSeed } = await import("./matching-profiles");
  const agents = process.argv.includes("--agents");
  const candidates = agents || process.argv.includes("--matching") ? await matchingProfiles(root) : [];
  if (agents) {
    const { sampleRecruitment } = await import("./agent-sample");
    await prisma.job.createMany({ data: sampleRecruitment(candidates) });
  }
  await prisma.runtimeState.createMany({ data: [
    { key: "mock-ingestion:sandbox", value: "synthetic-only-v1" },
    { key: "app-state", value: { users } },
    ...demoSeed(candidates)
  ] });
  if (agents) {
    const { MockIngestionWorker } = await import("../lib/server/services/ingestion/worker");
    const { mockInbox } = await import("../lib/server/services/ingestion/mock-source");
    // Two further files will be available for the manual preview and sync.
    const worker = new MockIngestionWorker(async () => (await mockInbox()).filter(f => !["mock-revision", "mock-similar"].includes(f.id)));
    await worker.scan({ ...users[0], role: "Managing Director" });
    console.log("Operations → AI Agents · six queued samples and two incoming files");
  }
  await prisma.$disconnect();
  console.log("\nLocal synthetic CV demo · http://127.0.0.1:3417");
  if (candidates.length) console.log("Jobs · CV matching demo ·", candidates.length, "synthetic profiles");
  console.log("Executive and owner logins:", users.map((user) => user.email).join(", "));
  console.log("Temporary demo password:", password);
  console.log("Disposable test directory:", root);
  if (process.argv.includes("--prepare-only")) return;
  const child = spawn(bin("next"), ["dev", "--webpack", "--hostname", "127.0.0.1", "--port", "3417"], { stdio: "inherit" });
  child.once("exit", (code) => { process.exitCode = code ?? 0; });
}

main().catch(() => { console.error("Could not prepare the isolated demo database or server."); process.exitCode = 1; });
