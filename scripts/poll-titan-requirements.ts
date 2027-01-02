import { getAIProvider } from "../lib/server/services/ai/aiProviderFactory";
import { pollRequirements } from "../lib/server/services/requirement-intake/intake";
import { createTitanMailbox } from "../lib/server/services/requirement-intake/titan-mailbox";
import { prisma } from "../lib/server/services/prisma.service";

async function main() {
  if (process.env.TITAN_REQUIREMENT_INTAKE_ENABLED !== "true") {
    console.log("Titan requirement intake is disabled.");
    return;
  }
  const account = (process.env.TITAN_INTAKE_ACCOUNT || "").trim().toLowerCase();
  const password = process.env.TITAN_INTAKE_APP_PASSWORD || "";
  const folder = (process.env.TITAN_INTAKE_FOLDER || "").trim();
  const host = (process.env.TITAN_INTAKE_HOST || "imap.titan.email").trim();
  const startAt = process.env.TITAN_INTAKE_START_AT || "";
  const since = new Date(startAt);
  if (!account.includes("@") || !password || !folder || !/T.+(?:Z|[+-]\d{2}:\d{2})$/i.test(startAt) || !Number.isFinite(since.getTime())) {
    throw Error("Titan mailbox, app password, folder and ISO start date are required.");
  }
  const senderClients = new Map<string, string>();
  for (const entry of (process.env.TITAN_INTAKE_SENDER_CLIENTS || "").split(",").filter(Boolean)) {
    const [rawSender, rawClient, extra] = entry.split("=");
    const sender = rawSender.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender) || extra !== undefined || senderClients.has(sender)) {
      throw Error("Check the Titan sender-to-client mapping.");
    }
    senderClients.set(sender, (rawClient || "").trim());
  }
  if (!senderClients.size) throw Error("At least one allowed requirement sender is required.");
  const provider = getAIProvider("standard");
  if (provider.getProviderName() === "disabled") throw Error("The configured ATS AI provider is disabled.");
  const result = await pollRequirements(createTitanMailbox({ account, password, folder, host }), provider, {
    account, folder, since, senderClients
  });
  console.log(JSON.stringify(result));
}

main().catch(() => {
  console.error("Titan requirement intake failed. Check configuration, IMAP connectivity and AI availability. The last incomplete message will be retried.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
