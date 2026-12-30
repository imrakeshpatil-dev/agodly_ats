// Independent process used only by the synthetic crash and concurrency tests.
import { existsSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";

async function run() {
  const root = process.env.AGODLY_DATA_DIR || "";
  if (path.dirname(root) !== path.resolve(tmpdir()) || !path.basename(root).startsWith("ats-h-test-") ||
      !existsSync(path.join(root,"fixture-only")) || process.env.DATABASE_URL !== "file:" + path.join(root,"mock-ingestion.sqlite")) {
    throw Error("Requires the disposable Phase H test fixture");
  }
  const { MockIngestionWorker } = await import("../lib/server/services/ingestion/worker");
  const { candidateStoreService } = await import("../lib/server/services/candidate-store.service");
  const { prisma } = await import("../lib/server/services/prisma.service");
  const worker = new MockIngestionWorker();
  const executive = {id:"mock-exec",email:"mock-exec@agodly.com",name:"Demo",role:"Managing Director" as const};
  const row = (await worker.queue(executive)).find(r => r.fileName === "fusion.docx" && r.status === "PENDING");
  if (!row) throw Error("Missing synthetic review");
  if (process.argv.includes("--interrupt")) {
    // Exit during the actual SQLite transaction, after the file and candidate
    // write but before the ledger commit. No finally block can clean up.
    const save = candidateStoreService.addReviewedCandidate.bind(candidateStoreService);
    candidateStoreService.addReviewedCandidate = async (...args) => {
      await save(...args);
      process.exit(78);
    };
  }
  await new Promise<void>(resolve => {
    process.once("message", () => resolve());
    process.send?.("ready");
  });
  try {
    const result = await worker.decide(executive,row.key,row.reviewId,"approve");
    if (!result.includes("imported")) throw Error("Not imported");
  } catch (e) {
    if ((e as {statusCode?:number}).statusCode !== 409) throw e;
    process.exitCode = 9;
  } finally {
    await prisma.$disconnect();
    if (process.connected) process.disconnect?.();
  }
}
run().catch((err) => { console.error("Fixture worker failed",err?.name,err?.code,err?.message?.slice(-200)); process.exitCode = 1; if (process.connected) process.disconnect?.(); });
