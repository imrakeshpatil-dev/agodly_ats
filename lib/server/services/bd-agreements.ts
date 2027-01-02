import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { AppError } from "../middleware/error.middleware";

const key = "business-development:agreements:v1";
const date = z.union([z.iso.date(), z.literal("")]);
const title = z.string().trim().min(1).max(150);

// Store a view-only URL shape. Never fetch a URL, request sharing, retain query
// credentials or use the CV repository's OAuth connection for a BD document.
function driveView(value: string) {
  const file = /^https:\/\/drive\.google\.com\/file\/(?:u\/\d+\/)?d\/([\w-]{10,180})(?:\/(?:view|preview))?\/?(?:[?#]\S*)?$/.exec(value);
  const legacy = /^https:\/\/drive\.google\.com\/open\?id=([\w-]{10,180})(?:[&#]\S*)?$/.exec(value);
  if (file || legacy) return "https://drive.google.com/file/d/" + (file || legacy)![1] + "/view";
  const doc = /^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([\w-]{10,180})(?:\/(?:view|edit|preview))?\/?(?:[?#]\S*)?$/.exec(value);
  return doc ? "https://docs.google.com/" + doc[1] + "/d/" + doc[2] + "/preview" : "";
}
const docSchema = z.strictObject({
  title,
  url: z.string().trim().max(2048).transform(driveView).refine(Boolean)
});
const fields = {
  accountId: z.string().min(1).max(250),
  title,
  kind: z.enum(["NDA", "MSA", "Vendor registration", "SOW", "Other"]),
  status: z.enum(["Draft", "Awaiting signature", "Submitted", "Signed", "Approved", "Terminated", "Declined"]),
  startDate: date,
  expiryDate: date,
  paymentTerms: z.enum(["", "On receipt", "Net 7", "Net 15", "Net 30", "Net 45", "Net 60", "Net 90", "Per agreement"]),
  engagementModel: z.enum(["", "C2C", "C2H", "FTE", "Mixed", "Project", "Other"]),
  documents: z.array(docSchema).max(12)
};
const save = z.strictObject({
  action: z.enum(["agreementSave","agreementRenew"]), agreementId: z.uuid().optional(),
  version: z.number().int().positive().optional(), ...fields
});
const record = z.object(fields);
type Revision = z.infer<typeof record> & {
  version: number; updatedAt: string; updatedBy: string; actorId: string;
};
type Entry = { id: string; versions: Revision[] };
const effective = (status: string) => status === "Signed" || status === "Approved";

export function agreementState(agreement: Pick<Revision,"status"|"startDate"|"expiryDate">, today: string, renewalDays: number) {
  if (!effective(agreement.status)) return agreement.status;
  if (agreement.startDate > today) return "Scheduled";
  if (!agreement.expiryDate) return "Active";
  const remaining = (Date.parse(agreement.expiryDate) - Date.parse(today)) / 86400000;
  return remaining < 0 ? "Expired" : remaining <= renewalDays ? "Expiring" : "Active";
}

function validate(command: unknown) {
  const parsed = save.safeParse(command);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    throw new AppError(field === "documents"
      ? "Use a Google Drive file, Doc, Sheet or Slides link and give each document a name."
      : "Check the agreement details and try again.", 400);
  }
  const item = parsed.data;
  if (Boolean(item.agreementId) !== Boolean(item.version)) {
    throw new AppError("Refresh the agreement before editing it.", 400);
  }
  if (item.kind === "Vendor registration" ? ["Awaiting signature","Signed"].includes(item.status)
    : ["Submitted","Approved"].includes(item.status)) {
    throw new AppError("Choose a valid status for this agreement type.", 400);
  }
  if (effective(item.status) && !item.startDate) throw new AppError("Enter an effective date.", 400);
  if (item.expiryDate && item.startDate > item.expiryDate) {
    throw new AppError("Expiry cannot precede the effective date.", 400);
  }
  const ids = item.documents.map(d => d.url.split("/d/")[1].split("/")[0]);
  if (new Set(ids).size !== ids.length) throw new AppError("Each file can be linked once per agreement.", 409);
  return item;
}

const normalized = (text: string) => text.trim().toLowerCase().replace(/\s+/g," ");
const latest = (row: Entry) => row.versions[row.versions.length - 1];

export async function bdAgreements(
  tx: Prisma.TransactionClient,
  actor: { id: string; name: string; role: string },
  snapshot: { accounts: { id: string }[]; settings: { renewalDays: number } },
  command?: unknown
) {
  if (!["BD Executive","BD Manager","Managing Director","CEO"].includes(actor.role)) {
    throw new AppError("You do not have access to this action.", 403);
  }
  // The parent service has already checked live team membership inside this transaction.
  const allowed = new Set(snapshot.accounts.map(a => a.id));
  const saved = await tx.runtimeState.findUnique({ where: { key } });
  const items = (saved?.value ?? []) as unknown as Entry[];
  const now = new Date();
  if (command !== undefined) {
    const input = validate(command);
    const entry = items.find(row => row.id === input.agreementId && latest(row).accountId === input.accountId);
    if (!allowed.has(input.accountId) || (input.agreementId && !entry)) {
      throw new AppError("Agreement or account unavailable. Refresh the workspace.", 404);
    }
    if (entry && latest(entry).version !== input.version) {
      throw new AppError("A newer version was saved. Refresh and review it before editing.", 409);
    }
    if (input.action === "agreementRenew") {
      const current = entry && latest(entry);
      if (!current?.expiryDate || !effective(current.status) || input.kind !== current.kind ||
          input.status !== current.status || input.startDate !== current.startDate || input.expiryDate <= current.expiryDate) {
        throw new AppError("Renewal must extend the current term. Add a separate agreement for a new term.", 400);
      }
    }
    if (items.some(row => row !== entry && latest(row).accountId === input.accountId &&
      latest(row).kind === input.kind && normalized(latest(row).title) === normalized(input.title))) {
      throw new AppError("This account already has an agreement with that type and title. Edit it to record a renewal.", 409);
    }
    // Append a revision, never rewrite the prior record or move a document between accounts.
    const revision: Revision = {
      ...record.parse(input), version: (input.version || 0) + 1, actorId: actor.id,
      updatedBy: actor.name, updatedAt: now.toISOString()
    };
    if (entry) entry.versions.push(revision);
    else items.push({ id: randomUUID(), versions: [revision] });
    const value = items as unknown as Prisma.InputJsonValue;
    await tx.runtimeState.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
  const today = new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Kolkata"}).format(now);
  return { agreements: items.filter(row => allowed.has(latest(row).accountId)).map(row => {
    const current = latest(row);
    return {
      id: row.id, ...current, state: agreementState(current,today,snapshot.settings.renewalDays),
      // Do not return obsolete links to the browser after a document is removed or replaced.
      history: row.versions.slice(0,-1).map(({documents,...fields}) => ({ ...fields, documentCount: documents.length }))
    };
  }) };
}
