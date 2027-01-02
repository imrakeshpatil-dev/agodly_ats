import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma.service";
import { clientLinks as links, clientLinksKey as key, clientKey as norm, type ClientLink as Link } from "../client-aliases";
import { sheetStatusKey } from "../job.service";

type Tx = Prisma.TransactionClient;
type ClientRef = { id: string; name: string };
type Request = { alias: string; clientName: string; draftIds: string[] };
// The Clients screen uses the ATS directory. Jobs reference the relational client by
// the same ID. Never create a client or silently choose between two possible matches.
async function directory(tx: Tx): Promise<ClientRef[]> {
  const app = await tx.runtimeState.findUnique({ where: { key: "app-state" } });
  const rows = (app?.value as { clients?: ClientRef[] } | undefined)?.clients;
  return Array.isArray(rows) ? rows.filter(c => c && typeof c.name === "string" && c.id) : [];
}

function resolver(clients: ClientRef[], rules: Link[], visible: ClientRef[]) {
  const byName = new Map<string, string | null>();
  for (const c of clients) {
    const name = norm(c.name);
    byName.set(name, byName.has(name) ? null : c.id);
  }
  const current = new Set(visible.map(c => c.id));
  const existing = new Set(clients.map(c => c.id));
  for (const rule of rules) {
    // Pin to the approved ID. A missing client must not fall back to a namesake.
    const name = rule.clientName && norm(rule.clientName);
    const valid = (!name || (byName.get(name) === rule.clientId &&
      visible.some(c => c.id === rule.clientId && norm(c.name) === name))) &&
      current.has(rule.clientId) && existing.has(rule.clientId) &&
      !visible.some(c => norm(c.name) === rule.alias && c.id !== rule.clientId) &&
      (!byName.has(rule.alias) || byName.get(rule.alias) === rule.clientId);
    byName.set(rule.alias, valid ? rule.clientId : null);
    if (name && byName.get(name) !== rule.clientId) byName.set(name, null);
  }
  return (name: string) => byName.get(norm(name)) ?? null;
}

export async function sheetClientResolver(tx: Tx) {
  const rules = await links(tx);
  const clients = await tx.client.findMany({ select: { id: true, name: true } });
  return resolver(clients, rules, rules.length ? await directory(tx) : []);
}

// Deployment-only operation. A single transaction connects the selected drafts and
// stores the approved alias. Polls never revisit these assignments after the edit.
export async function installSheetClientLink(request: Request) {
  const alias = norm(request.alias);
  const name = norm(request.clientName);
  const ids = request.draftIds.map(id => id.trim().toUpperCase()).sort();
  if (!alias || !name || alias === name || !ids.length || ids.some(id => !id) || new Set(ids).size !== ids.length) {
    throw Error("INVALID_LINK");
  }
  return prisma.$transaction(async tx => {
    const rules = await links(tx);
    const visible = await directory(tx);
    const candidates = visible.filter(c => norm(c.name) === name);
    const clients = await tx.client.findMany({ select: { id: true, name: true, notes: true } });
    const matches = clients.filter(c => norm(c.name) === name);
    const client = matches[0];
    if (candidates.length !== 1 || matches.length !== 1 || candidates[0].id !== client.id ||
        /preserve (a legacy|the ATS) job-to-client reference/i.test(client.notes || "")) throw Error("CHECK_EXISTING_CLIENT");
    if ([...clients, ...visible].some(c => norm(c.name) === alias && c.id !== client.id)) throw Error("ALIAS_CONFLICT");
    const previous = rules.find(r => r.alias === alias);
    if (previous) {
      if (previous.clientId !== client.id || JSON.stringify(previous.draftIds) !== JSON.stringify(ids)) throw Error("LINK_CONFLICT");
      return { updated: 0 };
    }
    const state = await tx.runtimeState.findUnique({ where: { key: sheetStatusKey } });
    const poll = state?.value as { checkedAt?: string; failed?: boolean } | undefined;
    const age = Date.now() - Date.parse(poll?.checkedAt || "");
    if (poll?.failed !== false || !Number.isFinite(age) || age < 0 || age >= 600000) throw Error("SYNC_REQUIRED");
    const sources = await tx.requirementSheetSource.findMany({ where: { reqId: { in: ids } }, include: { job: true } });
    if (sources.length !== ids.length) throw Error("MISSING_SOURCE");
    let updated = 0;
    for (const source of sources) {
      const job = source.job;
      // An unrelated edit (for example, a revised JD) must stay flagged for the
      // manager. Only the client field changes, and both snapshots must agree.
      const sameOpenClient = [source.original, source.latest].every(snapshot => {
        const row = snapshot as string[];
        return row[0] === source.reqId && norm(row[1]) === alias && ["open","active"].includes(norm(row[10]));
      });
      if (!source.imported || (source.issue && source.issue !== "Review sheet changes") ||
          !source.rowNumber || !sameOpenClient || !job || job.visibilityScope !== "RECRUITMENT_TEAM" ||
          job.status !== "DRAFT" || job.approvedAt || job.approvedByUserId ||
          (job.clientId && job.clientId !== client.id)) throw Error("CHECK_DRAFTS");
      if (job.clientId === client.id) continue;
      const result = await tx.job.updateMany({
        where: { id: job.id, updatedAt: job.updatedAt, clientId: null, status: "DRAFT", approvedAt: null },
        data: { clientId: client.id }
      });
      if (result.count !== 1) throw Error("DRAFT_CHANGED");
      await tx.jobAudit.create({ data: {
        jobId: job.id, jobTitle: job.title, actorName: "Google Sheets intake", action: "SHEET_CLIENT_LINKED",
        fromStatus: "DRAFT", toStatus: "DRAFT", reason: "Approved client alias",
        changes: { reqId: source.reqId, clientId: { from: null, to: client.id } }
      } });
      updated++;
    }
    const value = [...rules, { alias, clientId: client.id, draftIds: ids }];
    await tx.runtimeState.upsert({ where: { key }, create: { key, value }, update: { value } });
    if (await tx.client.count() !== clients.length) throw Error("CLIENT_COUNT_CHANGED");
    return { updated };
  });
}

export async function verifySheetClientLinks() {
  return prisma.$transaction(async tx => {
    const rules = await links(tx);
    const ids = rules.flatMap(r => r.draftIds);
    if (!ids.length) return { links: 0, matched: 0, expected: 0 };
    const resolve = await sheetClientResolver(tx);
    const sources = await tx.requirementSheetSource.findMany({
      where: { reqId: { in: ids } }, select: { reqId: true, job: { select: { clientId: true } } }
    });
    const assigned = new Map(sources.map(s => [s.reqId, s.job?.clientId]));
    const matched = rules.reduce((n, rule) => n + (resolve(rule.alias) === rule.clientId
      ? rule.draftIds.filter(id => assigned.get(id) === rule.clientId).length : 0), 0);
    return { links: rules.length, matched, expected: ids.length };
  });
}
