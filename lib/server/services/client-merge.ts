// Private maintenance operation. The caller must stop the cached ATS process
// for apply. No web handler can supply client IDs or request a merge.
import type { Prisma } from "@prisma/client";
import { isDeepStrictEqual } from "node:util";
import { clientKey, clientLinks, clientLinksKey, redirectBulkReferences, redirectProfile, redirectReference } from "./client-aliases";
import { prisma } from "./prisma.service";
import { sheetClientResolver } from "./requirement-intake/sheet-client-links";

type Row = Record<string, unknown>;
type DirectoryClient = Row & { id: string; name: string };
type Directory = {
  clients: DirectoryClient[]; jobs?: Row[]; placements?: Row[]; interviews?: Row[];
  bulkUpload?: Row; bulkUploadByUser?: Record<string, Row>;
};
type Request = { alias: string; clientName: string; draftIds?: string[]; approvedClientId?: string };
const json = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value));
function check(ok: unknown, code: string): asserts ok {
  if (!ok) throw Error(code);
}

function byName<T extends { id: string; name: string }>(clients: T[], name: string) {
  return clients.filter(c => clientKey(c.name) === name);
}

// Read the original approval solely on the server. Never infer a corporate
// relationship from a similar name or expand this operation to other aliases.
export async function originalAliasRequest() {
  const rules = await clientLinks();
  const rule = rules[0];
  check(rules.length === 1 && rule.draftIds.length === 4 && new Set(rule.draftIds).size === 4, "CHECK_ALIAS");
  const target = await prisma.client.findUniqueOrThrow({ where: { id: rule.clientId } });
  const sources = await prisma.requirementSheetSource.findMany({ where: { reqId: { in: rule.draftIds } } });
  const audits = await prisma.jobAudit.findMany({ where: { action: "SHEET_CLIENT_LINKED" } });
  check(audits.length === 4 && sources.length === 4 && sources.every(source => audits.some(audit => {
    const change = audit.changes as { reqId?: string; clientId?: { to?: string } } | null;
    return source.jobId === audit.jobId && change?.reqId === source.reqId && change.clientId?.to === target.id &&
      clientKey((source.original as string[])[1]) === rule.alias;
  })), "CHECK_APPROVAL_HISTORY");
  return { alias: rule.alias, clientName: target.name, draftIds: rule.draftIds, approvedClientId: target.id };
}

export async function mergeClientAlias(request: Request, apply: boolean) {
  const alias = clientKey(request.alias);
  const name = clientKey(request.clientName);
  check(alias && name && alias !== name, "INVALID_NAMES");
  return prisma.$transaction(async tx => {
    const links = await clientLinks(tx);
    const rules = links.filter(l => l.alias === alias);
    const rule = rules[0];
    check(rules.length === 1 && rule.draftIds.length && !links.some(l => l.alias === name), "CHECK_ALIAS");
    if (request.approvedClientId) check(links.length === 1 && rule.clientId === request.approvedClientId, "CHECK_ALIAS");
    if (request.draftIds) check(isDeepStrictEqual([...rule.draftIds].sort(), [...request.draftIds].sort()), "CHECK_SOURCES");
    const state = await tx.runtimeState.findUniqueOrThrow({ where: { key: "app-state" } });
    const app = state.value as unknown as Directory;
    const clients = await tx.client.findMany();
    const [target] = byName(clients, name);
    const [current] = byName(app.clients, name);
    check(byName(clients, name).length === 1 && byName(app.clients, name).length === 1 &&
      current.id === target.id && target.id === rule.clientId &&
      !/preserve (a legacy|the ATS) job-to-client reference/i.test(target.notes || ""), "CHECK_TARGET");
    const aliases = byName(clients, alias);
    const visible = byName(app.clients, alias);
    const retiredId = rule.retiredId || aliases[0]?.id;
    check(retiredId && retiredId !== target.id && !links.some(l => l.clientId === retiredId ||
      (l !== rule && l.retiredId === retiredId)), "CHECK_DUPLICATE");
    const linked = await tx.requirementSheetSource.findMany({
      where: { reqId: { in: rule.draftIds } }, select: { imported: true, original: true, latest: true, job: { select: { clientId: true } } }
    });
    check(linked.length === rule.draftIds.length && linked.every(s => s.imported &&
      [s.original,s.latest].every(raw => [alias,name].includes(clientKey((raw as string[])[1]))) &&
      (s.job?.clientId === target.id || s.job?.clientId === retiredId)), "CHECK_SOURCES");
    const archiveKey = "client-merge:" + retiredId;
    const archive = await tx.runtimeState.findUnique({ where: { key: archiveKey } });
    const finalCheck = async () => {
      const resolve = await sheetClientResolver(tx);
      check(resolve(alias) === target.id && resolve(name) === target.id &&
        !await tx.job.count({ where: { clientId: retiredId } }), "CHECK_MAPPING");
    };
    if (rule.retiredId) {
      check(archive && !aliases.length && !visible.length &&
        ![...clients, ...app.clients].some(c => c.id === retiredId) &&
        linked.every(s => s.job?.clientId === target.id), "CHECK_PRIOR_MERGE");
      await finalCheck();
      return { alreadyMerged: true, jobs: 0, placements: 0, profiles: 0 };
    }
    check(!archive && aliases.length === 1 && visible.length === 1 && visible[0].id === retiredId &&
      app.clients.filter(c => c.id === retiredId || c.id === target.id).length === 2, "CHECK_DIRECTORY");
    const duplicate = aliases[0];
    const link = { ...rule, retiredId, clientName: current.name };
    const appBefore = { ...current };
    // Keep both originals in a private record, fill blanks only. Never replace
    // an existing account owner, contact, industry, or notes with defaults.
    for (const field of ["owner","industry","contact","email","phone","location","notes"]) {
      if (!String(current[field] ?? "").trim() && String(visible[0][field] ?? "").trim()) current[field] = visible[0][field];
    }
    const missing: Record<string,string> = {};
    for (const field of ["contact","email","phone","location","notes"] as const) {
      const value = duplicate[field];
      if (!target[field]?.trim() && value?.trim() && !(field === "notes" && /legacy ATS state/.test(value))) missing[field] = value;
    }
    const jobs = await tx.job.findMany({ select: {
      id: true, title: true, status: true, clientId: true, ownerUserId: true, assignedRecruiterId: true,
      approvedAt: true, approvedByUserId: true, updatedAt: true
    }, orderBy: { id: "asc" } });
    const moving = jobs.filter(j => j.clientId === retiredId);
    const sources = await tx.requirementSheetSource.findMany({ where: { job: { clientId: retiredId } } });
    check(sources.every(s => [s.original, s.latest].every(raw =>
      [alias, name].includes(clientKey((raw as string[])[1])))), "CHECK_SOURCES");
    check(!await tx.requirementEmailSource.count({ where: { job: { clientId: retiredId } } }), "CHECK_MAIL_HISTORY");
    const roster = await tx.runtimeState.findUniqueOrThrow({ where: { key: "candidate-store" } });
    const data = roster.value as unknown as { candidates: Row[] };
    check(Array.isArray(data.candidates), "CHECK_ROSTER");
    app.clients = app.clients.filter(c => c.id !== retiredId);
    const placements = (app.placements || []).filter(row => redirectReference(row, link));
    for (const row of [...app.jobs || [], ...app.interviews || []]) redirectReference(row, link);
    for (const snapshot of [app.bulkUpload, ...Object.values(app.bulkUploadByUser || {})]) redirectBulkReferences(snapshot, link);
    const profiles = data.candidates.filter(c => redirectProfile(c.parsedData, link));
    const relational = (await tx.candidate.findMany({ select: { id: true, parsedData: true, updatedAt: true } }))
      .filter(c => redirectProfile(c.parsedData, link));
    const pools = (await tx.candidatePool.findMany({ select: { id: true, sourceInsight: true, updatedAt: true } }))
      .filter(pool => {
        const insight = pool.sourceInsight as Prisma.JsonObject | null;
        const ids = insight?.commonClientIds;
        if (!insight || !Array.isArray(ids) || !ids.includes(retiredId)) return false;
        insight.commonClientIds = [...new Set(ids.map(id => id === retiredId ? target.id : id))];
        return true;
      });
    const summary = { alreadyMerged: false, jobs: moving.length, placements: placements.length, profiles: profiles.length + relational.length };
    if (!apply) return summary;

    await tx.runtimeState.create({ data: { key: archiveKey, value: json({
      at: new Date().toISOString(), target, duplicate, directory: [appBefore, visible[0]],
      jobs: moving.map(j => j.id), placements: placements.map(p => p.id), candidates: profiles.map(c => c.id),
      relationalCandidates: relational.map(c => c.id), pools: pools.map(p => p.id)
    }) } });
    if (Object.keys(missing).length) await tx.client.update({ where: { id: target.id }, data: missing });
    for (const job of moving) {
      await tx.job.update({ where: { id: job.id, clientId: retiredId }, data: { clientId: target.id, updatedAt: job.updatedAt } });
      await tx.jobAudit.create({ data: { jobId: job.id, jobTitle: job.title, actorName: "ATS maintenance",
        action: "CLIENT_MERGED", fromStatus: job.status, toStatus: job.status, reason: "Approved client consolidation",
        changes: { clientId: { from: retiredId, to: target.id } } } });
      job.clientId = target.id;
    }
    for (const c of relational) await tx.candidate.update({
      where: { id: c.id }, data: { parsedData: json(c.parsedData), updatedAt: c.updatedAt }
    });
    for (const p of pools) await tx.candidatePool.update({
      where: { id: p.id }, data: { sourceInsight: json(p.sourceInsight), updatedAt: p.updatedAt }
    });
    if (profiles.length) await tx.runtimeState.update({ where: { key: roster.key }, data: { value: json(data) } });
    await tx.runtimeState.update({ where: { key: state.key }, data: { value: json(app) } });
    await tx.runtimeState.update({ where: { key: clientLinksKey }, data: { value: links.map(l => l === rule ? link : l) } });
    check(!await tx.job.count({ where: { clientId: retiredId } }), "CHECK_JOBS");
    await tx.client.delete({ where: { id: retiredId } });

    const after = await tx.job.findMany({ select: {
      id: true, title: true, status: true, clientId: true, ownerUserId: true, assignedRecruiterId: true,
      approvedAt: true, approvedByUserId: true, updatedAt: true
    }, orderBy: { id: "asc" } });
    check(isDeepStrictEqual(jobs, after) && await tx.client.count() === clients.length - 1, "CHECK_JOBS");
    check(isDeepStrictEqual((await tx.runtimeState.findUniqueOrThrow({ where: { key: state.key } })).value, app) &&
      isDeepStrictEqual((await tx.runtimeState.findUniqueOrThrow({ where: { key: roster.key } })).value, data), "CHECK_SNAPSHOTS");
    await finalCheck();
    return summary;
  }, { timeout: 30000 });
}
