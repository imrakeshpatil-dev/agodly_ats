import { AppError } from "../../middleware/error.middleware";
import { hostname } from "node:os";
import { unlink } from "node:fs/promises";
import { resolveRuntimeDataPath } from "../../utils/runtime-data";
import { prisma } from "../prisma.service";
import { mockIngestionEnabled } from "./mock-config";

const prefix = "mock-import:writing:";
export const intentKey = (reviewKey: string) => prefix + reviewKey;

export async function recordIntent(reviewKey: string, name: string) {
  if (!mockIngestionEnabled()) throw Error("Offline imports only");
  // Reserve the review before opening a file or starting a read/write transaction.
  const key = intentKey(reviewKey);
  const value = {host:hostname(), pid:process.pid, name};
  try {
    await prisma.runtimeState.create({data:{key, value}});
    return {key, value:{equals:value}};
  } catch (error) {
    if ((error as {code?:string}).code === "P2002") throw new AppError("This review is being imported",409);
    throw error;
  }
}

// Only a dead writer on this host can be recovered. The intent disappears
// atomically with a successful import. Never sweep unrelated files by age.
export async function recoverInterruptedImports() {
  if (!mockIngestionEnabled()) throw Error("Offline recovery only");
  const marker = await prisma.runtimeState.findUnique({where:{key:"mock-ingestion:sandbox"}});
  if (marker?.value !== "synthetic-only-v1") throw Error("Isolated demo database required");
  const rows = await prisma.runtimeState.findMany({where:{key:{startsWith:prefix}}});
  let removed = 0;
  for (const row of rows) {
    const owner = row.value as { host?:string; pid?:number; name?:string };
    const name = owner?.name || "";
    const where = {key:row.key, value:{equals:owner}};
    if (!/^agent-[a-f0-9-]{36}\.(docx|pdf)$/.test(name) || owner?.host !== hostname() ||
        !owner.pid || !Number.isSafeInteger(owner.pid) || owner.pid < 1) continue;
    try { process.kill(owner.pid, 0); continue; }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== "ESRCH") continue; }
    // Re-read after checking the PID. The writer could have committed and exited.
    if (!await prisma.runtimeState.findFirst({where})) continue;
    await unlink(resolveRuntimeDataPath("resumes/" + name)).catch(err => {
      if (err.code !== "ENOENT") throw err;
    });
    removed += (await prisma.runtimeState.deleteMany({where})).count;
  }
  return removed;
}
