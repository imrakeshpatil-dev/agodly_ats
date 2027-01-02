import { currentClientId } from "../client-aliases";
import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getAIErrorCategory, type AIProvider } from "../ai/aiProvider";
import { jobService } from "../job.service";
import { prisma } from "../prisma.service";
import { extractRequirement, readRequirementEvidence } from "./extract";
import type { IntakeMailbox, IntakeMessage } from "./types";

export interface IntakePolicy {
  account: string;
  folder: string;
  since: Date;
  senderClients: ReadonlyMap<string, string>;
}

const stableText = (text: string) => text.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
const key = (...parts: string[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");

export async function pollRequirements(mailbox: IntakeMailbox, provider: AIProvider, policy: IntakePolicy) {
  const pollKey = "requirement-intake:v1:" + key(mailbox.namespace);
  const leaseKey = pollKey + ":lease";
  const claim = randomUUID();
  const report = { created: 0, duplicate: 0, review: 0, ignored: 0, busy: false };
  const acquired = await prisma.$transaction(async tx => {
    await tx.runtimeState.deleteMany({ where: { key: leaseKey, updatedAt: { lt: new Date(Date.now() - 60 * 60_000) } } });
    const active = await tx.runtimeState.findUnique({ where: { key: leaseKey }, select: { key: true } });
    if (active) return false;
    await tx.runtimeState.create({ data: { key: leaseKey, value: claim } });
    return true;
  }).catch(error => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  });
  if (!acquired) return { ...report, busy: true };
  try {
    const row = await prisma.runtimeState.findUnique({ where: { key: pollKey } });
    const cursor = row?.value as { uidValidity: string; uid: number } | null;
    await mailbox.withBatch(cursor, policy.since, new Set(policy.senderClients.keys()), async batch => {
      for await (const message of batch.messages) {
        if (message.uidValidity !== batch.uidValidity || !Number.isSafeInteger(message.uid) || message.uid < 1) {
          throw Error("Invalid Titan message identity");
        }
        const outcome = await processMessage(mailbox.namespace, provider, policy, message);
        report[outcome] += 1;
        const value = { uidValidity: message.uidValidity, uid: message.uid };
        await prisma.runtimeState.upsert({ where: { key: pollKey }, create: { key: pollKey, value }, update: { value } });
      }
    });
    return report;
  } finally {
    await prisma.runtimeState.deleteMany({ where: { key: leaseKey, value: { equals: claim } } });
  }
}

async function processMessage(namespace: string, provider: AIProvider, policy: IntakePolicy, message: IntakeMessage) {
  if (message.receivedAt < policy.since) return "ignored";
  const sender = message.sender.trim().toLowerCase();
  const configuredClient = policy.senderClients.get(sender);
  if (configuredClient === undefined) return "ignored";
  const messageId = message.messageId.trim().slice(0, 500);
  const sourceKey = messageId
    ? key("message-id", policy.account.toLowerCase(), sender, messageId)
    : key("uid", namespace, message.uidValidity, String(message.uid));
  if (await prisma.requirementEmailSource.findUnique({ where: { key: sourceKey }, select: { key: true } })) return "duplicate";

  const evidence = await readRequirementEvidence(message);
  const saveSource = {
    key: sourceKey, mailbox: policy.account, folder: policy.folder, messageId: messageId || null,
    uidValidity: message.uidValidity, uid: String(message.uid), receivedAt: message.receivedAt,
    sender: sender.slice(0, 320), subject: message.subject.trim().slice(0, 240)
  };
  const evidenceText = [evidence.body, ...evidence.attachments.map(file => file.text)].filter(Boolean).join("\n");
  if (!evidenceText.trim()) {
    await prisma.requirementEmailSource.create({ data: { ...saveSource, status: "REVIEW", reason: "No readable requirement text" } });
    return "review";
  }
  const mappedClient = await currentClientId(configuredClient);
  const clientId = mappedClient
    ? (await prisma.client.findUnique({ where: { id: mappedClient }, select: { id: true } }))?.id ?? null : null;
  // The subject can be the only distinction between two requests with identical boilerplate.
  const subject = stableText(message.subject).replace(/^(?:(?:re|fw|fwd)\s*:\s*)+/, "");
  const fingerprint = key("content", clientId || sender, subject, stableText(evidenceText));
  const sameContent = await prisma.requirementEmailSource.findUnique({ where: { fingerprint }, select: { jobId: true } });
  if (sameContent) {
    await prisma.requirementEmailSource.create({ data: { ...saveSource, jobId: sameContent.jobId, status: "DUPLICATE" } });
    return "duplicate";
  }
  const result = await extractRequirement(provider, message.subject, evidence).catch(error => {
    if (getAIErrorCategory(error) !== "invalid_response") throw error;
    return null;
  });
  if (!result) {
    await prisma.requirementEmailSource.create({ data: { ...saveSource, status: "REVIEW", reason: "Could not validate extracted requirement details" } });
    return "review";
  }
  if (result.classification === "IGNORE") {
    await prisma.requirementEmailSource.create({ data: { ...saveSource, status: "IGNORED" } });
    return "ignored";
  }
  if (result.classification === "REVIEW") {
    await prisma.requirementEmailSource.create({ data: { ...saveSource, status: "REVIEW", reason: "Review ambiguous or multiple roles in Titan" } });
    return "review";
  }
  // A model-generated ID must be present in the original evidence as a complete token.
  const reference = stableText(result.clientReference || "");
  const tokens = stableText(message.subject + " " + evidenceText).split(/[^\p{L}\p{N}_/-]+/u);
  const clientReferenceKey = reference && tokens.includes(reference)
    ? key("requisition", clientId || sender, reference) : null;

  return prisma.$transaction(async tx => {
    await tx.requirementEmailSource.create({ data: { ...saveSource, status: "PROCESSING" } });
    const duplicates = [{ fingerprint }, ...(clientReferenceKey ? [{ clientReferenceKey }] : [])];
    const match = await tx.requirementEmailSource.findFirst({ where: { OR: duplicates }, select: { jobId: true } });
    if (match) {
      await tx.requirementEmailSource.update({ where: { key: sourceKey }, data: { status: "DUPLICATE", jobId: match.jobId } });
      return "duplicate";
    }
    const job = await jobService.createEmailRequirementDraft(tx, { ...result.job, clientId });
    await tx.requirementEmailSource.update({
      where: { key: sourceKey }, data: { status: "CREATED", jobId: job.id, fingerprint, clientReferenceKey }
    });
    return "created";
  });
}
