import "dotenv/config";
import { accessSync } from "node:fs";
import { mergeClientAlias, originalAliasRequest } from "../lib/server/services/client-merge";
import { prisma } from "../lib/server/services/prisma.service";

// No private identifiers are supplied by CI. Only the original single
// approved link with a complete audit for each source is eligible.
async function run() {
  const mode = process.argv[2];
  if (!["--preview","--apply","--verify"].includes(mode)) throw Error("CHECK_REQUEST");
  if (!process.env.DATABASE_URL?.startsWith("file:")) throw Error("CHECK_DATABASE");
  accessSync(process.env.DATABASE_URL.slice(5));
  const request = await originalAliasRequest();
  const result = await mergeClientAlias(request, mode === "--apply");
  if (mode === "--verify" && !result.alreadyMerged) throw Error("CHECK_RESULT");
  if (mode === "--preview") {
    console.log("CLIENT_MERGE_PREVIEW_VERIFIED");
    if (!result.jobs && !result.placements && !result.profiles) console.log("CLIENT_MERGE_NO_DIRECT_ASSIGNMENTS");
  } else if (mode === "--apply") {
    console.log("CLIENT_MERGE_TRANSACTION_VERIFIED");
  } else {
    console.log("CLIENT_MERGE_DIRECTORY_AND_SOURCES_VERIFIED");
  }
}

run().catch(error => {
  const message = error instanceof Error ? error.message : "";
  console.error("CLIENT_MERGE_STOPPED", /^(CHECK_[A-Z_]+|INVALID_NAMES)$/.test(message) ? message : "INSPECT_PRIVATELY");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
