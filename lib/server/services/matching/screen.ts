import type { CandidateRecord } from "../../types/candidate";
import { roleFits, skillsIn, terms, type Requirements, type Term } from "./requirements";

const action = /\b(?:built|implemented|deployed|delivered|designed|developed|migrated|architected|engineered|configured|integrated|automated|maintained|customi[sz]ed|optimi[sz]ed|led|created|managed|rolled out|owned|responsible for|spearheaded|launched|orchestrated|shipped|released|refactored|provisioned|authored|programmed|moderni[sz]ed|operated|administered|tuned|headed|directed|drove)\b/i;
const indirect = /\b(?:no|not|never|lacks?|training|course|workshops?|certification|observed|shadowed|learning|exposure only|assisted|familiarity|attended|studying|planned to|would have|was going to)\b/i;
// Distinguish the implementer from the beneficiary ("built a portal for suppliers").
const thirdParty = /\b(?:(?:consulting|consultancy|implementation|external|partner|client|other|another|offshore|third[- ]party|separate|vendor|support|infrastructure)\s+(?:firms?|compan(?:y|ies)|teams?|partners?|providers?|agenc(?:y|ies)|consultants?)|consultanc(?:y|ies)|vendors?|suppliers?|subcontractors?|contractors?|partners?|third[- ]part(?:y|ies)|team members?|colleagues?)\b/i;

function personalDelivery(clause: string) {
  const verb = action.exec(clause);
  if (!verb || indirect.test(clause)) return false;
  if (thirdParty.test(clause.slice(0, verb.index))) return false;
  const agent = clause.split(/\bby\s+/i)[1];
  if (agent && thirdParty.test(agent)) return false;
  if (/\bresponsible for\b/i.test(clause) &&
      !/\b(?:development|deployment|implementation|delivery|migration|configuration|integration)\b/i.test(clause)) return false;
  return true;
}

// Keep verbatim excerpts. A limitation after "without" does not negate earlier
// work, and skills excluded there must not be credited as hands-on evidence.
function evidenceClauses(text: string) {
  const statements = text.split(/\n+|(?<=[.!?;])\s+|\s+(?:but|whereas|while|although|however)\s+/i);
  return statements.flatMap(statement => {
    const excerpt = statement.trim().replace(/^projects?(?: \d+)?:\s*/i, "")
      .split(/\b(?:without|rather than|instead of)\b/i, 1)[0].trim();
    // Preserve a single claim when "and" simply connects technologies.
    if (excerpt.length > 500) return [];
    const clauses: string[] = [];
    let start = 0;
    for (const split of excerpt.matchAll(/(?:,\s*|\s+and\s+)/gi)) {
      const next = split.index + split[0].length;
      const rest = excerpt.slice(next);
      const verb = action.exec(rest);
      if (!verb || verb.index > 70) continue;
      const subject = rest.slice(0, verb.index);
      if (/,|\band\b/i.test(subject) || !thirdParty.test(subject)) continue;
      clauses.push(excerpt.slice(start, split.index).trim());
      start = next;
    }
    clauses.push(excerpt.slice(start));
    return clauses;
  });
}
const asText = (value: unknown) => typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, 90) : "";
const record = (value: unknown): Record<string,unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string,unknown> : {};

function readEvidence(candidate: CandidateRecord) {
  const text = asResume(candidate);
  const claims = evidenceClauses(text)
    .filter(s => s.length >= 12 && s.length <= 500 && !s.includes("@") && !/(?:₹|\b(?:INR|CTC|salary|contract rate|monthly rate|compensation)\b)/i.test(s) &&
      !/^(?:skills|designation|education|current role|contract rate|compensation|name|location|availability):/i.test(s))
    .filter(personalDelivery)
    .map(quote => ({ quote, skills: skillsIn(quote, true) }));
  return { mentions: skillsIn(text, true), claims };
}

function asResume(candidate: CandidateRecord) {
  const text = candidate.parsedData?.resumeText;
  return candidate.parsingStatus === "COMPLETED" && typeof text === "string" ? text.slice(0, 40000) : "";
}

const days = (value: string) => /^immediate$/i.test(value) ? 0 : /^\d+\s*days?$/i.test(value) ? parseInt(value) : NaN;
function compatible(term: Term, actual: string, expected: string) {
  if (!expected) return "For reference";
  if (!actual) return "Unconfirmed";
  if (term === "availability" || term === "rate") {
    const amount = (s: string) => term === "rate" ? Number(s.replace(/₹|inr|,|\/month/gi, "").trim()) : days(s);
    if (!Number.isFinite(amount(actual))) return "Unconfirmed";
    return amount(actual) <= amount(expected) ? "Meets" : "Outside limit";
  }
  return actual.toLowerCase() === expected.toLowerCase() ? "Meets" : "Different";
}

function checkTerms(c: CandidateRecord, req: Requirements, canSeeRate: boolean) {
  const confirmed = record(c.parsedData?.terms);
  const commercial = record(c.parsedData?.commercial);
  const values = {
    rate: asText(confirmed.contractRate ?? commercial.contractRate),
    availability: asText(confirmed.availability ?? commercial.availability),
    shift: asText(confirmed.shift ?? commercial.shiftFlexibility), location: asText(c.location),
    duration: confirmed.duration ? asText(confirmed.duration) + " months" : "",
    model: asText(confirmed.model ?? commercial.hiringPreference)
  };
  return terms.filter(key => key !== "rate" || canSeeRate).map(key => {
    const expected = req.constraints[key] || "";
    const actual = values[key];
    const state = key === "availability" && expected && !confirmed.confirmedAt ? "Unconfirmed" : compatible(key, actual, expected);
    return { key, actual, expected, state };
  });
}

// The caller supplies only authorised rows. Technical assessment never reads
// identity, location, compensation or availability.
function technical(c: CandidateRecord, req: Requirements) {
  const { claims, mentions } = readEvidence(c);
  const direct = new Set(claims.flatMap(claim => claim.skills));
  const matched = req.mandatory.filter(s => direct.has(s));
  const missing = req.mandatory.filter(s => !direct.has(s));
  const adjacent = missing.filter(s => mentions.includes(s));
  const preferred = req.preferred.filter(s => direct.has(s));
  const evidence = claims.filter(claim => claim.skills.some(s => matched.includes(s) || preferred.includes(s)));
  const relevant = [...new Set(evidence.filter(claim => claim.skills.some(s => matched.includes(s)))
    .map(claim => claim.quote.toLowerCase()))];
  const skillLine = req.experienceSkill && asResume(c).split("\n").find(line =>
    line.toLowerCase().startsWith(req.experienceSkill!.toLowerCase() + " experience:"));
  const skillYears = skillLine ? skillLine.match(/:\s*(\d+(?:\.\d+)?)\s*years?\b/i)?.[1] : undefined;
  const years = req.experienceSkill ? (skillYears ? Number(skillYears) : null) : c.experienceYears;
  const fits = roleFits(c.currentRole, req.role);
  const senior = !req.minYears || (years !== null && years >= req.minYears);
  const gaps = [
    ...missing.map(s => s + (adjacent.includes(s) ? " mentioned only" : " not evidenced")),
    ...(!fits ? ["Role needs confirmation · " + req.role] : []),
    ...(!senior ? ["Requires " + req.minYears + "+ " + (req.experienceSkill || "total") + " years"] : [])
  ];
  const coverage = matched.length / req.mandatory.length;
  const ratios = [coverage, relevant.length ? coverage * (relevant.length > 1 ? 1 : 0.8) : 0,
    Math.min(1, relevant.length / 2),
    ((req.role && fits ? 1 : 0) + (req.minYears && senior ? 1 : 0)) / ((req.role ? 1 : 0) + (req.minYears ? 1 : 0) || 1),
    req.preferred.length ? preferred.length / req.preferred.length : 0];
  const labels = ["Mandatory skills", "Hands-on work", "Project evidence", "Role & seniority", "Preferred skills"];
  const breakdown = labels.map((label, i) => {
    const applicable = !(i === 3 && !req.role && !req.minYears) && !(i === 4 && !req.preferred.length);
    const max = applicable ? req.weights[i] : 0;
    return { label, max, points: Math.round(max * ratios[i] * 10) / 10 };
  });
  const score = Math.round(100 * breakdown.reduce((s, b) => s + b.points, 0) / breakdown.reduce((s, b) => s + b.max, 0));
  const questions = [
    missing.length ? "What did you personally deliver using " + missing.join(", ") + "?" :
      "Walk through a production change you owned using " + matched.join(", ") + ".",
    "What was your role, how long did you work on it and what measurable result did you achieve?"
  ];
  return { skillYears: skillYears ? Number(skillYears) : null, matched, missing, adjacent, preferred, gaps, score, breakdown, questions, evidence: evidence.slice(0, 6),
    related: matched.length > 0 || adjacent.length > 0 };
}

export function screenCandidates(rows: CandidateRecord[], req: Requirements, canSeeRate = false) {
  const active = rows.filter(c => c.status === "ACTIVE" && !c.deletedAt && !c.mergedInto);
  const ranked = active.map(c => {
    const assessment = technical(c, req);
    const checks = checkTerms(c, req, canSeeRate);
    const gaps = [...assessment.gaps, ...checks.filter(t => t.expected && t.state !== "Meets").map(t => t.key + " · " + t.state)];
    return { id: c.id, name: c.name, role: c.currentRole, owner: c.recruiter, years: c.experienceYears,
      relevantYears: assessment.matched.length && c.parsedData?.relevantFor === c.currentRole ? c.parsedData?.relevantYears ?? null : null,
      hasCv: Boolean(c.resumeUrl), ...assessment, checks, confirmedAt: asText(record(c.parsedData?.terms).confirmedAt),
      gaps, eligible: !gaps.length, recommendation: gaps.length ? "Clarify gaps before shortlisting" : "Review with recruiter" };
  }).filter(row => row.related).sort((a,b) => b.score - a.score || a.id.localeCompare(b.id));
  const matches = ranked.filter(row => row.eligible);
  const review = ranked.filter(row => !row.eligible);
  return { requirements: req, searched: active.length, noCv: active.filter(c => !asResume(c)).length, matches, review };
}
