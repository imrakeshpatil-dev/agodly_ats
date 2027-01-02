import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import type { IntakeMailbox, IntakeMessage } from "./types";

const MAX_BYTES = 8 * 1024 * 1024;
const titanHosts = new Set(["imap.titan.email", "imap0101.titan.email"]);

export interface TitanMailboxConfig {
  account: string;
  password: string;
  folder: string;
  host: string;
}

export function createTitanMailbox(
  config: TitanMailboxConfig,
  makeClient: (options: NonNullable<ConstructorParameters<typeof ImapFlow>[0]>) => ImapFlow = options => new ImapFlow(options)
): IntakeMailbox {
  if (!titanHosts.has(config.host)) throw Error("Choose an approved Titan IMAP host");
  const namespace = [config.host, config.account.toLowerCase(), config.folder].join("\u0000");
  return {
    namespace,
    async withBatch(cursor, since, allowedSenders, read) {
      const client = makeClient({
        host: config.host, port: 993, secure: true,
        auth: { user: config.account, pass: config.password },
        logger: false, disableAutoIdle: true, connectionTimeout: 15_000,
        greetingTimeout: 10_000, socketTimeout: 45_000, maxLiteralSize: MAX_BYTES,
        maxResponseSize: MAX_BYTES + 512 * 1024
      });
      client.on("error", () => { client.close(); });
      try {
        await client.connect();
        const lock = await client.getMailboxLock(config.folder, { readOnly: true });
        try {
          const mailbox = client.mailbox;
          if (!mailbox || !mailbox.readOnly) throw Error("Titan mailbox did not open in read-only mode");
          const uidValidity = String(mailbox.uidValidity);
          const high = mailbox.uidNext - 1;
          const low = cursor?.uidValidity === uidValidity ? cursor.uid + 1 : 1;
          const result = low <= high
            ? await client.search({ uid: low + ":" + high, since }, { uid: true }) : [];
          const ids = (result || []).sort((a, b) => a - b).slice(0, 12);
          async function* messages(): AsyncIterable<IntakeMessage> {
            for (const uid of ids) {
              const metadata = await client.fetchOne(String(uid), { envelope: true, size: true, internalDate: true }, { uid: true });
              if (!metadata) continue;
              const from = metadata.envelope?.from || [];
              const envelope = {
                uid, uidValidity, messageId: metadata.envelope?.messageId || "",
                subject: metadata.envelope?.subject || "", sender: from.length === 1 ? from[0].address || "" : "",
                receivedAt: new Date(metadata.internalDate || 0)
              };
              if (!allowedSenders.has(envelope.sender.trim().toLowerCase()) || !metadata.size || metadata.size > MAX_BYTES || !Number.isFinite(envelope.receivedAt.getTime()) || envelope.receivedAt < since) {
                yield { ...envelope, receivedAt: Number.isFinite(envelope.receivedAt.getTime()) ? envelope.receivedAt : new Date(0), body: "", attachments: [] };
                continue;
              }
              const message = await client.fetchOne(String(uid), { source: true }, { uid: true });
              if (!message || !message.source) throw Error("Titan message source could not be fetched");
              const parsed = await simpleParser(message.source, { skipTextToHtml: true, skipImageLinks: true });
              yield {
                ...envelope, body: (parsed.text || "").slice(0, 30_000),
                attachments: parsed.attachments.filter(item => /\.(pdf|docx|txt)$/i.test(item.filename || ""))
                  .slice(0, 4).map(item => ({ name: item.filename!.slice(0, 180), content: item.content }))
              };
            }
          }
          return await read({ uidValidity, messages: messages() });
        } finally {
          lock.release();
        }
      } finally {
        client.close();
      }
    }
  };
}
