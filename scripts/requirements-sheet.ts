// Deployment only. Validate the per-file grant before enabling polls. Do not log workbook
// identifiers, row data, credentials or Google error payloads in the public build logs.
import "dotenv/config";
import dotenv from "dotenv";
import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { loadSheet, sheetsEnabled, workbookId } from "../lib/server/services/requirement-intake/sheet-reader";

async function configure() {
  const incoming = process.env.DEPLOY_REQUIREMENTS_SHEET_ID;
  if (!incoming) return;
  const text = await readFile(".env", "utf8");
  const saved = dotenv.parse(text);
  if (saved.ATS_REQUIREMENTS_SHEET_ID && saved.ATS_REQUIREMENTS_SHEET_ID !== incoming) {
    throw Error("Changing sources requires migration");
  }
  // Respect an explicit operator pause on subsequent releases.
  if (saved.ATS_REQUIREMENTS_SHEET_ENABLED === "false") {
    console.log("SHEET_INTAKE_PAUSED");
    return;
  }
  process.env.ATS_REQUIREMENTS_SHEET_ID = incoming;
  if (process.env.AGODLY_MOCK_INGESTION === "true") throw Error("Mock mode");
  await loadSheet();
  console.log("SHEET_READ_ACCESS_VERIFIED");
  if (saved.ATS_REQUIREMENTS_SHEET_ID === incoming && saved.ATS_REQUIREMENTS_SHEET_ENABLED === "true") return;
  const next = text.split(/\r?\n/).filter(line => !/^\s*(?:export\s+)?ATS_REQUIREMENTS_SHEET_(ID|ENABLED)\s*=/.test(line));
  next.push("ATS_REQUIREMENTS_SHEET_ID=" + workbookId(), "ATS_REQUIREMENTS_SHEET_ENABLED=true", "");
  const tmp = ".env.sheet-" + randomUUID();
  try {
    await writeFile(tmp, next.join("\n"), { flag: "wx", mode: 0o600 });
    await rename(tmp, ".env");
  } finally { await rm(tmp, { force: true }); }
  console.log("SHEET_INTAKE_CONFIGURED");
}

// This check only reads the scheduler's persisted result. It never runs a manual sync.
async function verify() {
  if (process.env.ATS_REQUIREMENTS_SHEET_ENABLED !== "true" && process.argv[2] === "--after-restart") return;
  if (!sheetsEnabled()) throw Error("Intake off");
  workbookId();
  const { prisma } = await import("../lib/server/services/prisma.service");
  const since = Number(process.argv[3]) * 1000;
  if (!Number.isSafeInteger(since) || since <= 0) throw Error("Missing verification time");
  for (let i = 0; i < 35; i++) {
    const state = await prisma.runtimeState.findUnique({ where: { key: "sheet-intake:status" } });
    const summary = state?.value as { started?: number; checkedAt?: string; failed?: boolean; linked?: number; created?: number; open?: number; invalid?: number[] } | undefined;
    if (summary && !summary.failed && Number(summary.started) >= since && Date.parse(summary.checkedAt || "") >= since) {
      const sources = await prisma.requirementSheetSource.findMany({ select: { issue: true, latest: true, jobId: true, job: { select: {
        status: true, visibilityScope: true, approvedAt: true, approvedByUserId: true, clientId: true,
        assignedRecruiterId: true, ownerUserId: true
      } } } });
      const jobs = sources.flatMap(s => s.job ? [s.job] : []);
      if (jobs.length !== summary.linked || jobs.some(j => j.visibilityScope !== "RECRUITMENT_TEAM" ||
          (j.status === "DRAFT" && (j.approvedAt || j.assignedRecruiterId || j.ownerUserId)) ||
          (j.status === "ACTIVE" && (!j.approvedAt || !j.approvedByUserId)))) throw Error("Check job access");
      if (sources.some(s => !s.issue && !s.jobId && ["open","active"].includes(String((s.latest as string[])[10]).toLowerCase()))) throw Error("Untracked open row");
      const { verifySheetClientLinks } = await import("../lib/server/services/requirement-intake/sheet-client-links");
      const links = await verifySheetClientLinks();
      if (links.links) console.log(links.matched === links.expected ? "SHEET_CLIENT_LINKS_VERIFIED" : "SHEET_CLIENT_LINKS_CHANGED");
      console.log("SHEET_POLL_VERIFIED", summary.checkedAt);
      console.log("SHEET_MANAGEMENT_GATE_VERIFIED");
      if (summary.invalid?.length || sources.some(s => s.issue && s.issue !== "Inactive in sheet")) console.log("SHEET_REVIEW_NEEDED");
      const open = sources.filter(s => ["open", "active"].includes(String((s.latest as string[])[10]).toLowerCase()));
      if (open.length && open.length === summary.open && open.every(s => s.job?.status === "DRAFT" && !s.issue) &&
          sources.every(s => open.includes(s) || !s.jobId)) console.log("SHEET_ALL_OPEN_AS_DRAFTS_OTHERS_SKIPPED");
      if (open.length && open.every(s => s.job && !s.job.clientId)) console.log("SHEET_ALL_OPEN_NEED_CLIENT");
      if (jobs.some(j => j.status === "DRAFT" && !j.clientId)) console.log("SHEET_CLIENT_REVIEW_NEEDED");
      if (summary.created === 0) console.log("SHEET_NO_NEW_DRAFTS");
      return;
    }
    await wait(2000);
  }
  throw Error("No fresh sync");
}

// The protected request is supplied to this step alone, after backup and a fresh poll.
// It is never stored in .env, the repository, public logs, or the server process.
async function linkClients() {
  const input = process.env.ATS_SHEET_CLIENT_LINK_ONCE;
  delete process.env.ATS_SHEET_CLIENT_LINK_ONCE;
  if (!input) return;
  if (!sheetsEnabled()) throw Error("Disabled");
  workbookId();
  const { installSheetClientLink, verifySheetClientLinks } = await import("../lib/server/services/requirement-intake/sheet-client-links");
  const { prisma } = await import("../lib/server/services/prisma.service");
  const request = JSON.parse(Buffer.from(input, "base64").toString("utf8"));
  const before = await prisma.client.count();
  const result = await installSheetClientLink(request);
  const check = await verifySheetClientLinks();
  if (check.matched !== check.expected || !check.links || await prisma.client.count() !== before) throw Error("CHECK_RESULT");
  console.log("SHEET_CLIENT_EXISTING_RECORD_VERIFIED");
  console.log("SHEET_CLIENT_DRAFTS_VERIFIED", result.updated);
  console.log("SHEET_CLIENT_COUNT_UNCHANGED");
}

const run = process.argv[2] === "--configure" ? configure : process.argv[2] === "--link-clients" ? linkClients : verify;
run().catch((error: unknown) => {
  if (error instanceof Error && ["INVALID_LINK","CHECK_EXISTING_CLIENT","ALIAS_CONFLICT","LINK_CONFLICT","SYNC_REQUIRED",
      "MISSING_SOURCE","CHECK_DRAFTS","DRAFT_CHANGED","CLIENT_COUNT_CHANGED","CHECK_RESULT"].includes(error.message)) {
    console.error("SHEET_CLIENT_LINK", error.message);
  }
  console.error("Google Sheets verification failed. Check the protected configuration, Requirements tab and last sync in Jobs.");
  process.exitCode = 1;
});
