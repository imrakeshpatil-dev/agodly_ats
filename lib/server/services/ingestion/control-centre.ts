import { accessPrefix } from "./access-audit";
import type { AuthUser } from "../auth.service";
import type { CandidateRecord } from "../../types/candidate";
import { prisma } from "../prisma.service";
import { candidateStoreService } from "../candidate-store.service";
import { authorizeMockExecutive, presentedQueue } from "./worker";
import { mockFolders } from "./mock-source";

type FileRow = Awaited<ReturnType<typeof presentedQueue>>[number];
type Staff = Record<string, unknown>;
type Job = { id: string; title: string; openings: number; openedAt: Date | null; createdAt: Date; assignedRecruiterId: string | null };
const day = 86400000;
// Date-only ATS fields use the India business day, regardless of server TZ.
export const indiaDay = (date: Date) => new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);
const daysBetween = (today: string, earlier: string) => (Date.parse(today) - Date.parse(earlier)) / day;
const person = (users: Staff[], id: unknown) => String(users.find(u => u.id === id)?.name || "Unassigned");

export function uploadCounts(rows: FileRow[]) {
  const pending = rows.filter(r => r.status === "PENDING");
  return {
    detected: rows.length, extracted: rows.filter(r => r.outcome === "EXTRACTED").length,
    failed: rows.filter(r => r.outcome === "FAILED").length,
    incomplete: rows.filter(r => r.outcome === "INCOMPLETE").length,
    unsupported: rows.filter(r => r.outcome === "UNSUPPORTED").length,
    exact: rows.filter(r => r.classification === "EXACT_DUPLICATE").length,
    possible: rows.filter(r => r.classification === "PROBABLE_DUPLICATE").length,
    updated: rows.filter(r => r.classification === "UPDATED_CV").length,
    ready: pending.filter(r => r.classification === "NEW").length,
    pending: pending.length, imported: rows.filter(r => r.status === "IMPORTED").length,
    dismissed: rows.filter(r => r.status === "DISMISSED").length
  };
}

export function recruitmentReport(candidates: CandidateRecord[], jobs: Job[], users: Staff[], now: Date) {
  const today = indiaDay(now);
  const stages = ["Submitted", "Client Review", "Interview", "Offer"];
  const active = candidates.filter(c => c.status === "ACTIVE" && !c.deletedAt && !c.mergedInto);
  const open = jobs.map(j => ({
    id: j.id, title: j.title, owner: person(users, j.assignedRecruiterId), openings: j.openings,
    age: Math.max(0, daysBetween(today, indiaDay(j.openedAt || j.createdAt))),
    inProgress: active.filter(c => c.jobId === j.id && stages.includes(c.stage)).length
  })).sort((a,b) => b.age - a.age);
  const pool = active.map(c => {
    const submissions = Array.isArray(c.parsedData?.submissions) ? c.parsedData.submissions : [];
    const current = submissions.find(s => s?.jobId === c.jobId && s.currentStage === c.stage);
    const due = String(c.parsedData?.nextFollowUpDate || "");
    const followUp = /^\d{4}-\d{2}-\d{2}$/.test(due) && daysBetween(today, due) > 0 &&
      !["Onboarded", "Dropped", "Pool"].includes(c.stage);
    const feedback = ["Client Review", "Interview"].includes(c.stage) && !String(current?.feedback || "").trim();
    const created = new Date(c.createdAt);
    const ownerId = c.assignedRecruiterId || c.ownerUserId;
    return { name: c.name, ownerId, owner: person(users, ownerId), stage: c.stage, feedback,
      followUp, due: followUp ? due : "", age: Number.isFinite(created.getTime()) ? daysBetween(today, indiaDay(created)) : -1 };
  });
  const team = new Set([...users.filter(u => ["Recruiter", "TA Manager"].includes(String(u.role))).map(u => String(u.id)),
    ...pool.map(c => c.ownerId)]);
  return {
    today, open, poolSize: pool.length,
    pipeline: stages.map(stage => ({ stage, count: pool.filter(c => c.stage === stage).length })),
    attention: pool.filter(c => c.feedback || c.followUp).sort((a,b) => (a.due || "z").localeCompare(b.due || "z"))
      .map(({ name, owner, stage, feedback, due }) => ({ name, owner, stage, feedback, due })),
    weeks: [3, 2, 1, 0].map(i => ({
      from: indiaDay(new Date(now.getTime() - (7 * i + 6) * day)),
      to: indiaDay(new Date(now.getTime() - 7 * i * day)),
      count: pool.filter(c => c.age >= i * 7 && c.age < (i + 1) * 7).length
    })),
    recruiters: [...team].map(id => {
      const owned = pool.filter(c => c.ownerId === id);
      return { name: person(users, id), pool: owned.length,
        added: owned.filter(c => c.age >= 0 && c.age < 28).length,
        pipeline: owned.filter(c => stages.includes(c.stage)).length,
        interviews: owned.filter(c => c.stage === "Interview").length,
        offers: owned.filter(c => c.stage === "Offer").length,
        overdue: owned.filter(c => c.followUp).length };
    })
  };
}

export async function controlCentre(user: AuthUser) {
  return prisma.$transaction(async tx => {
    const users = await authorizeMockExecutive(tx, user);
    const rows = await presentedQueue(tx, users, user);
    const { candidates } = await candidateStoreService.transactionPool(tx);
    const jobs = await tx.job.findMany({ where: { status: "ACTIVE", archivedAt: null },
      select: { id: true, title: true, openings: true, assignedRecruiterId: true, openedAt: true, createdAt: true } });
    const logs = await tx.runtimeState.findMany({ where: { OR: [
      { key: { startsWith: "drive-sync:v1:" } }, { key: { startsWith: "mock-matching:audit:" } }
    ] } });
    const events = rows.flatMap(row => row.history.map(h => ({
      at: h.at, actor: h.actor, group: "Ingestion", action: h.action, uploaderId: row.uploaderId,
      detail: row.fileName + " · " + (row.outcome === "EXTRACTED" ? row.classification : row.outcome)
    })));
    const access = await tx.runtimeState.findMany({
      where:{key:{startsWith:accessPrefix}}, orderBy:{updatedAt:"desc"}, take:200
    });
    for (const log of access) {
      const item = log.value as Record<string, unknown>;
      events.push({at:String(item.at), actor:item.actorId ? person(users,item.actorId) : "Unauthenticated",
        group:"Access", uploaderId:"", action:String(item.action), detail:"HTTP " + item.status});
    }
    for (const log of logs) {
      const item = log.value as Record<string, unknown>;
      const sync = log.key.startsWith("drive-sync:");
      if (sync && item.syncedAt) {
        events.push({ at:String(item.syncedAt), actor:person(users,item.actorId), group:"Sync",
          uploaderId:"", action:"Drive discovery", detail:item.detected + " checked · " + item.added + " recorded" });
        continue;
      }
      events.push({ at: String(item.at), actor: person(users, sync ? item.actorId : item.userId),
        group: sync ? "Sync" : "Search", uploaderId: "", action: String(item.action),
        detail: sync ? item.detected + " checked · " + item.added + " queued" :
          item.action === "Search CVs" ? item.count + " suitable" : "JD preview" });
    }
    events.sort((a,b) => b.at.localeCompare(a.at));
    const now = new Date();
    return {
      asOf: now.toISOString(), lastSync: events.find(e => e.group === "Sync")?.at || null,
      counts: uploadCounts(rows), pendingCounts: uploadCounts(rows.filter(r => r.status === "PENDING")),
      uploads: mockFolders.map(({ ownerUserId: id }) => {
        const files = rows.filter(row => row.uploaderId === id);
        return { id, name: person(users, id), ...uploadCounts(files),
          lastUpload: files.map(row => row.uploadedAt).sort().at(-1) || null };
      }),
      events, recruitment: recruitmentReport(candidates, jobs, users, now)
    };
  });
}
