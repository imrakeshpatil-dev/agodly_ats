import type { Prisma } from "@prisma/client";
import { sheetClientResolver } from "./requirement-intake/sheet-client-links";
import { formulaError } from "./requirement-intake/sheet-review";

type Row = Record<string, unknown>;
type Account = { id: string; clientId: string | null };
type Feedback = { jobId?: string; kind: string; outcome?: string; createdAt: string };
type Tx = Prisma.TransactionClient;
type Summary = {
  id: string;
  accountId: string;
  reference: string;
  title: string;
  status: string;
  openings: number;
  jobType: string;
  countsAsDemand: boolean;
  requiredSkills: string[];
  joinDates: string[];
  createdAt: string;
  openedAt: string | null;
  closedAt: string | null;
  submissions: number;
  interviews: number;
  offers: number;
  joins: number;
  firstSubmissionAt: string | null;
  lastSubmissionAt: string | null;
  pendingSince: string | null;
  issue: string;
  source: "Google Sheets" | "ATS";
};

const str = (value: unknown) => typeof value === "string" ? value.trim() : "";
const rows = (value: unknown): Row[] => Array.isArray(value)
  ? value.filter(item => item && typeof item === "object" && !Array.isArray(item)) : [];
const cancelled = (value: unknown) => /^(?:cancelled|canceled|withdrawn|deleted|dropped)$/i.test(str(value));
const day = (value: unknown) => {
  const date = str(value).slice(0, 10);
  return /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date ? date : "";
};
const iso = (value: unknown) => {
  const raw = str(value);
  return day(raw) && Number.isFinite(Date.parse(raw)) ? new Date(raw).toISOString() : "";
};
const emptyTotals = {
  submissions: 0, interviews: 0, offers: 0, joins: 0,
  firstSubmissionAt: null, lastSubmissionAt: null, pendingSince: null
};

// Only identify an unlinked row by an unambiguous, approved client match.
// Neither the JD nor any commercial, contact or candidate fields leave this service.
export async function unlinkedBDRequirements(tx: Tx, accountIds: Map<string, string>) {
  const sources = await tx.requirementSheetSource.findMany({
    where: {
      OR: [{ jobId: null, imported: false }, { job: { is: { clientId: null, status: "DRAFT" } } }],
      rowNumber: { not: null }, issue: { not: "Duplicate Req ID" }
    },
    select: { reqId: true, jobId: true, original: true, latest: true, createdAt: true, issue: true }
  });
  if (!sources.length) return [];
  const resolve = await sheetClientResolver(tx);
  const result: Summary[] = [];
  for (const source of sources) {
    const row = source.latest;
    if (!Array.isArray(row) || row[0] !== source.reqId || !/^(open|active)$/i.test(str(row[10]))) continue;
    const clientId = resolve(str(row[1]));
    const accountId = clientId && accountIds.get(clientId);
    if (!accountId) continue;
    if (source.jobId && (!Array.isArray(source.original) || resolve(str(source.original[1])) !== clientId)) continue;
    const problems: string[] = [];
    if (source.jobId) problems.push("Draft needs a client link");
    if (!str(row[2])) problems.push("Missing role");
    if (!str(row[13])) problems.push("Missing work location");
    if (formulaError(str(row[14]))) problems.push("Check the bill ceiling in the sheet");
    if (!str(row[16])) problems.push("Missing JD");
    const seats = Number(str(row[9]));
    result.push({
      id: "sheet:" + source.reqId, accountId, reference: source.reqId,
      title: str(row[2]).slice(0, 140) || "Missing role", status: "UNLINKED",
      openings: Number.isSafeInteger(seats) && seats > 0 ? seats : 0,
      countsAsDemand: false, jobType: /^(C2C|C2H|FTE)$/i.test(str(row[4])) ? str(row[4]).toUpperCase() : "",
      requiredSkills: str(row[3]) ? [str(row[3]).slice(0,80)] : [], joinDates: [],
      createdAt: source.createdAt.toISOString(), openedAt: null, closedAt: null,
      issue: problems.join(" · ") || source.issue || "Review unlinked requirement", source: "Google Sheets", ...emptyTotals
    });
  }
  return result;
}

type Candidate = {
  id: string; status: string | null; deletedAt: string | null; mergedInto: string | null;
  stage: string | null; history: string | null; submissions: string | null;
};

// Read the small operational subset of the legacy JSON store, keeping resumes,
// personal data and unrelated candidate fields out of the BD request.
async function candidateIndex(tx: Tx) {
  const candidates = await tx.$queryRaw<Candidate[]>`
    SELECT json_extract(c.value,'$.id') AS id, json_extract(c.value,'$.status') AS status,
      json_extract(c.value,'$.deletedAt') AS deletedAt, json_extract(c.value,'$.mergedInto') AS mergedInto,
      json_extract(c.value,'$.stage') AS stage,
      CASE WHEN json_type(c.value,'$.parsedData.stageHistory') = 'array'
        THEN json_extract(c.value,'$.parsedData.stageHistory') END AS history,
      CASE WHEN json_type(c.value,'$.parsedData.submissions') = 'array'
        THEN json_extract(c.value,'$.parsedData.submissions') END AS submissions
    FROM RuntimeState s, json_each(s.value,'$.candidates') c
    WHERE s.key = 'candidate-store' AND c.type = 'object'`;
  const byId = new Map(candidates.filter(c => str(c.id)).map(c => [c.id, c]));
  function active(id: string) {
    let candidate = byId.get(id);
    const seen = new Set<string>();
    while (candidate?.mergedInto && !seen.has(candidate.id)) {
      seen.add(candidate.id);
      candidate = byId.get(candidate.mergedInto);
    }
    return candidate && !candidate.deletedAt && !candidate.mergedInto &&
      (!candidate.status || candidate.status === "ACTIVE") ? candidate : null;
  }
  return { candidates, active };
}

function first(map: Map<string, string>, id: string, date: string) {
  if (date && (!map.has(id) || date < map.get(id)!)) map.set(id, date);
}

function pendingSince(submissions: string[], feedback: Feedback[]) {
  // Feedback is recorded for the requirement as a whole. New submissions
  // after a response restart the timer. A repeated Pending never resets it.
  let answered = "";
  let explicit = "";
  for (const row of feedback) {
    const at = iso(row.createdAt);
    if (!at) continue;
    if (row.outcome !== "Pending") answered = at;
    else if (at > answered && (!explicit || explicit <= answered)) explicit = at;
  }
  const firstUnanswered = submissions.find(at => at > answered);
  return explicit > answered && (!firstUnanswered || explicit < firstUnanswered) ? explicit : firstUnanswered || null;
}

export async function bdDelivery(
  tx: Tx, accounts: Account[], app: { placements?: Row[]; interviews?: Row[] }, events: Feedback[]
) {
  const accountIds = new Map<string, string>();
  for (const account of accounts) if (account.clientId) accountIds.set(account.clientId, account.id);
  const requirements: Summary[] = [];
  const renewals: { accountId: string; jobId: string | null; endDate: string; count: number }[] = [];
  const placements = [...new Set(accountIds.values())].map(accountId => ({
    accountId, activeContracts: 0, closedContracts: 0, fte: 0
  }));
  if (!accountIds.size) return { requirements, renewals, placements };

  const jobs = await tx.job.findMany({
    where: { clientId: { in: [...accountIds.keys()] } },
    select: {
      id: true, title: true, clientId: true, referenceNo: true, openings: true, status: true,
      visibilityScope: true, jobType: true, requiredSkills: true, openedAt: true, approvedAt: true, createdAt: true,
      closedAt: true, archivedAt: true, sheetSource: { select: { reqId: true, issue: true } },
      requirementSubmissions: { select: { candidateId: true, submittedAt: true } }
    }
  });
  const stats = new Map(jobs.map(job => [job.id, {
    job, shared: job.visibilityScope === "RECRUITMENT_TEAM",
    submitted: new Map<string, string>(), interviewed: new Set<string>(), offered: new Set<string>(),
    joined: new Map<string,string>(), onboarding: new Map<string,string>(), placements: new Set<string>(),
    withdrawn: new Set<string>(), feedback: [] as Feedback[]
  }]));
  const ist = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });
  const today = ist.format(new Date());
  const { candidates, active } = await candidateIndex(tx);
  const linked = (row: Row) => {
    const entry = stats.get(str(row.jobId));
    if (entry && (!str(row.clientId) || row.clientId === entry.job.clientId)) return entry;
  };
  for (const entry of stats.values()) {
    for (const submission of entry.job.requirementSubmissions) {
      const candidate = active(submission.candidateId);
      if (candidate) first(entry.submitted, candidate.id, submission.submittedAt.toISOString());
    }
  }
  for (const candidate of candidates) {
    const current = active(candidate.id);
    if (!current) continue;
    const id = current.id;
    // A historical stage without a job must never be credited to a later job.
    for (const row of rows(JSON.parse(candidate.history || "[]"))) {
      const entry = linked(row);
      if (!entry || row.deletedAt) continue;
      const at = iso(row.movementDate) || iso(row.timestamp);
      if (!entry.shared && row.newStage === "Submitted") first(entry.submitted, id, at);
      if (row.newStage === "Interview") entry.interviewed.add(id);
      if (row.newStage === "Offer") entry.offered.add(id);
      if (row.newStage === "Onboarded" && at) {
        const joiningDay = ist.format(new Date(at));
        if (joiningDay <= today) first(entry.onboarding, id, joiningDay);
      }
    }
    for (const row of rows(JSON.parse(candidate.submissions || "[]"))) {
      const entry = linked(row);
      if (!entry) continue;
      if (cancelled(row.submissionStatus) || row.deletedAt) {
        entry.withdrawn.add(id);
        continue;
      }
      if (!entry.shared) first(entry.submitted, id, iso(row.submissionDate) || iso(row.createdAt));
      if (row.currentStage === "Interview" || row.interviewStatus === "Interview") entry.interviewed.add(id);
      if (row.currentStage === "Offer" || row.offerStatus === "Offer") entry.offered.add(id);
    }
  }
  for (const interview of rows(app.interviews)) {
    const candidate = active(str(interview.candidateId));
    if (candidate && !interview.deletedAt && !cancelled(interview.status)) linked(interview)?.interviewed.add(candidate.id);
  }
  const placed = new Set<string>();
  const contracts = new Map<string, { accountId: string; jobId: string | null; endDate: string; people: Set<string> }>();
  for (const placement of rows(app.placements)) {
    const candidate = active(str(placement.candidateId));
    if (!candidate || placement.deletedAt || cancelled(placement.status)) continue;
    const entry = linked(placement);
    if (str(placement.jobId) && !entry) continue;
    const accountId = accountIds.get(str(placement.clientId) || entry?.job.clientId || "");
    if (!accountId) continue;
    entry?.placements.add(candidate.id);
    const type = str(placement.engagementType) || entry?.job.jobType;
    const contract = ["Contractual", "C2C", "C2H"].includes(type || "");
    const start = contract ? day(placement.billableStartDate || placement.projectStartDate || placement.startDate)
      : day(placement.recognitionDate || placement.date || placement.projectStartDate);
    if (!start || start > today || (contract && placement.billingStatus === "Not Started")) continue;
    const endDate = day(placement.closureDate || placement.projectEndDate || placement.endDate);
    if (contract && endDate && endDate < start) continue;
    if (entry) first(entry.joined, candidate.id, start);
    const jobId = entry?.job.id || null;
    const summary = placements.find(item => item.accountId === accountId)!;
    const identity = JSON.stringify([accountId,jobId,candidate.id,start,contract]);
    if (placed.has(identity)) continue;
    placed.add(identity);
    if (!contract) {
      if (type === "FTE") summary.fte++;
      continue;
    }
    if (endDate && endDate < today) {
      summary.closedContracts++;
      continue;
    }
    if (candidate.stage !== "Onboarded") continue;
    summary.activeContracts++;
    if (!endDate) continue;
    const key = JSON.stringify([accountId, jobId, endDate]);
    const item = contracts.get(key) || { accountId, jobId, endDate, people: new Set<string>() };
    item.people.add(candidate.id);
    contracts.set(key, item);
  }
  for (const { accountId, jobId, endDate, people } of contracts.values()) {
    renewals.push({ accountId, jobId, endDate, count: people.size });
  }
  for (const event of events) {
    if (event.kind === "Feedback" && event.jobId && event.outcome) stats.get(event.jobId)?.feedback.push(event);
  }
  for (const entry of stats.values()) {
    const { job, submitted, interviewed, offered, joined, onboarding, withdrawn, feedback } = entry;
    for (const [id, at] of onboarding) if (!entry.placements.has(id)) joined.set(id, at);
    for (const id of withdrawn) {
      submitted.delete(id);
      interviewed.delete(id);
      offered.delete(id);
      joined.delete(id);
    }
    const dates = [...submitted.values()].sort();
    const sheet = job.sheetSource;
    const open = job.status === "ACTIVE" && !job.archivedAt && !job.closedAt;
    feedback.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    requirements.push({
      id: job.id, accountId: accountIds.get(job.clientId!)!, reference: sheet?.reqId || job.referenceNo || "",
      title: job.title, status: job.status, openings: job.openings,
      // A shared draft can be archived without ever receiving approval.
      // Legacy non-shared jobs may have no recorded opening timestamp.
      countsAsDemand: job.status !== "DRAFT" && Boolean(job.openedAt || job.approvedAt ||
        (!entry.shared && job.status !== "CANCELLED")),
      jobType: job.jobType || "", joinDates: [...joined.values()].sort(),
      requiredSkills: Array.isArray(job.requiredSkills) ? job.requiredSkills.map(str).filter(Boolean) : [],
      createdAt: job.createdAt.toISOString(), openedAt: (job.openedAt || job.approvedAt)?.toISOString() || null,
      closedAt: (job.closedAt || job.archivedAt)?.toISOString() || null,
      submissions: submitted.size, interviews: interviewed.size, offers: offered.size, joins: joined.size,
      firstSubmissionAt: dates[0] || null, lastSubmissionAt: dates[dates.length - 1] || null,
      pendingSince: open ? pendingSince(dates, feedback) : null,
      issue: sheet?.issue || "", source: sheet ? "Google Sheets" : "ATS"
    });
  }
  requirements.push(...await unlinkedBDRequirements(tx, accountIds));
  requirements.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  renewals.sort((a, b) => a.endDate.localeCompare(b.endDate));
  return { requirements, renewals, placements };
}
