import type { Prisma } from "@prisma/client";
import { AppError } from "../middleware/error.middleware";
import { extractBDJob } from "./bd-extract";
import { skillsIn } from "./matching/requirements";

// Pool estimates are intentionally coarser than the recruiter shortlist. No
// count, colour, wording or recommended action should distinguish 0 from 1–4.
const band = (n: number) => n < 5 ? "0–4" : n < 10 ? "5–9" : n < 25 ? "10–24" : "25+";
const unknown = (basis: string, nextStep: string, skillCount = 0) =>
  ({ band: "Not assessed", confirmedBand: "Not assessed", skillCount, basis, nextStep });
const text = (v: unknown) => typeof v === "string" ? v.trim().toLowerCase().replace(/\s+/g, " ") : "";
const tags = (v: unknown) => (Array.isArray(v) ? v : [v]).flatMap(item => text(item).split(/[,;|]/)).map(tag => text(tag).replace(/\.$/, "")).filter(Boolean);

// Match whole structured tags and the same technical aliases as recruiter
// matching. No arbitrary substring search across CVs, names or notes.
function tokens(values: string[]) {
  return new Set([...values, ...skillsIn(values.join(", "), true).map(text)]);
}

function criteria(job: { requiredSkills: unknown; title: string; jdText: string | null; description: string | null; minExperience: number | null }) {
  // The sheet often supplies just a technology family. Include specialisations
  // in the title and explicit must-haves in the stored JD. Never accept a
  // free-form technical query or experience threshold from the BD request.
  const jd = job.jdText?.trim() || job.description || "";
  const lines = jd.split(/[\n;]+/);
  const mandatory = lines.filter(line => /\b(?:mandatory|must[- ]haves?|skills?\s*:)/i.test(line));
  const stated = tags(job.requiredSkills);
  const extracted = extractBDJob(mandatory.length || stated.length ? mandatory.join("\n") : jd);
  const required = new Set<string>();
  for (const item of [...stated, ...tags(extracted.requiredSkills), ...skillsIn(job.title).map(text)]) {
    if (/^(?:n\/a|na|none|tbd|unspecified|communication|stakeholder management)$/.test(item)) continue;
    // Alias equivalence is narrow. Do not drop qualifiers on other tags.
    const alias = /^(?:oracle integration cloud|oracle process manufacturing|supply chain management|e[- ]business suite|visual builder (?:studio|cloud service)|revenue lifecycle management|ms fabric|powerbi)$/.test(item);
    required.add(alias ? text(skillsIn(item)[0]) || item : item);
  }
  const label = lines.find(line => /^\s*(?:(?:minimum|total|min) )?exp(?:erience)?\.?\s*[:–-]/i.test(line));
  const years = label && extractBDJob(label).experience.match(/^(\d{1,2}(?:\.\d+)?)(?:\s*(?:-|–|to)\s*\d{1,2})?\+?\s*(?:years?|yrs?)?$/i);
  return { required: [...required], minimum: job.minExperience ?? (years ? Number(years[1]) : 0) };
}

function confirmed(value: unknown, at: unknown, now: number) {
  const day = text(at);
  if (!/^\d{4}-\d\d-\d\d(?:t.*)?$/.test(day)) return false;
  const time = Date.parse(day);
  const date = Date.parse(day.slice(0,10));
  if (!Number.isFinite(time) || time > now || now - time > 30 * 86400000 ||
    !Number.isFinite(date) || new Date(date).toISOString().slice(0,10) !== day.slice(0,10)) return false;
  const availability = text(value);
  const days = availability.match(/^(\d{1,2})\s*days?$/);
  return /^(?:immediate(?:ly)?|available now)$/.test(availability) || (!!days && Number(days[1]) <= 30);
}

export async function bdPool(tx: Prisma.TransactionClient, jobId: string, clientId: string) {
  // The caller derives the client from live account access in this transaction.
  if (!clientId || !jobId) throw new AppError("Requirement unavailable.", 404);
  const job = await tx.job.findFirst({
    where: { id: jobId, clientId, status: { in: ["ACTIVE", "DRAFT"] }, archivedAt: null, closedAt: null },
    select: {
      requiredSkills: true, minExperience: true, title: true, jdText: true, description: true,
      requirementSubmissions: { select: { candidateId: true } }
    }
  });
  if (!job) throw new AppError("Requirement unavailable.", 404);
  const { required, minimum } = criteria(job);
  if (!required.length) return unknown("No technical skills identified.", "Confirm the required skills with the client first.");

  // Use the authoritative runtime pool. Only the structured indicators needed
  // here cross the SQLite boundary. Neither full profiles nor CVs are read out.
  const [store] = await tx.$queryRaw<{ kind: string }[]>`
    SELECT json_type(value,'$.candidates') AS kind FROM RuntimeState WHERE key = 'candidate-store'`;
  if (store?.kind !== "array") return unknown("Candidate pool unavailable.", "Ask recruitment to check the pool.", required.length);
  const rows = await tx.$queryRaw<{ id: string; merged: string | null; submitted: bigint; detail: string | null }[]>`
    SELECT json_extract(c.value, '$.id') AS id, json_extract(c.value, '$.mergedInto') AS merged,
      (EXISTS (SELECT 1 FROM json_each(c.value,'$.parsedData.submissions') s
        WHERE s.type = 'object' AND json_extract(s.value,'$.jobId') = ${jobId})
      OR EXISTS (SELECT 1 FROM json_each(c.value,'$.parsedData.stageHistory') h
        WHERE h.type = 'object' AND json_extract(h.value,'$.jobId') = ${jobId}
        AND json_extract(h.value,'$.newStage') IN ('Submitted','Client Review','Interview','Offer','Onboarded'))) AS submitted,
      CASE WHEN json_extract(c.value,'$.status') = 'ACTIVE'
        AND coalesce(json_extract(c.value,'$.deletedAt'), '') = ''
        AND coalesce(json_extract(c.value,'$.mergedInto'), '') = ''
        AND json_extract(c.value,'$.stage') IN ('Identified','Qualified','Pool')
        AND coalesce(json_extract(c.value,'$.trackingStatus'), json_extract(c.value,'$.parsedData.tracking.trackingStatus'), '') IN ('','Not Screened','Screened','Pool')
      THEN json_object(
        'skills', json_extract(c.value,'$.skills'),
        'technology', json_extract(c.value,'$.parsedData.technology'),
        'years', json_extract(c.value,'$.experienceYears'),
        'terms', json_extract(c.value,'$.parsedData.terms.availability'),
        'at', json_extract(c.value,'$.parsedData.terms.confirmedAt'),
        'verified', json_extract(c.value,'$.parsedData.availabilityVerified'),
        'availability', json_extract(c.value,'$.parsedData.availability'),
        'commercial', json_extract(c.value,'$.parsedData.commercial.availability'),
        'tracking', json_extract(c.value,'$.parsedData.tracking.availability'))
      END AS detail
    FROM RuntimeState r, json_each(r.value,'$.candidates') c
    WHERE r.key = 'candidate-store' AND c.type = 'object'`;
  const submitted = new Set(job.requirementSubmissions.map(s => s.candidateId));
  const aliases = new Map<string, string>();
  for (const row of rows) {
    if (row.submitted) submitted.add(row.id);
    if (row.merged) aliases.set(row.id, row.merged);
  }
  // A submission before a merge also disqualifies the surviving profile.
  for (const id of submitted) {
    const primary = aliases.get(id);
    if (primary) submitted.add(primary);
  }

  const now = Date.now();
  const matches = new Set<string>();
  const recent = new Set<string>();
  for (const row of rows) {
    if (!row.detail || !text(row.id) || submitted.has(row.id)) continue;
    const data: Record<string, unknown> = JSON.parse(row.detail);
    if (minimum && (typeof data.years !== "number" || data.years < minimum)) continue;
    if ([data.terms, data.availability, data.commercial, data.tracking].some(value =>
      /^(?:no|false|blocked)$|\b(?:unavailable|not (?:currently )?(?:available|interested|looking)|do not contact|on hold|already deployed)\b/.test(text(value)))) continue;
    const skills = tokens([...tags(data.skills), ...tags(data.technology)]);
    if (!required.every(item => skills.has(item))) continue;
    matches.add(row.id);
    if (data.verified !== 0 && confirmed(data.terms, data.at, now)) recent.add(row.id);
  }
  const result = band(matches.size);
  const confirmedBand = band(recent.size);
  return {
    band: result, confirmedBand, skillCount: required.length,
    basis: "All assessed skills in ATS tags" + (minimum ? " and at least " + minimum + " years of total experience" : "") +
      ". Includes Identified, Qualified and Pool profiles without a submission for this role. Confirmed means available within 30 days, verified in the last 30 days.",
    nextStep: result === "0–4" ? "Ask recruitment to check coverage and source additional profiles." :
      confirmedBand === "0–4" ? "Have recruitment confirm availability before promising a delivery date." :
        "Ask recruitment to verify CV evidence and current availability before committing."
  };
}
