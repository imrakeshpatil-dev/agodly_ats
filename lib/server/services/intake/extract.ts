import { execFile } from "node:child_process";
import path from "node:path";
import type { CandidateInput } from "../../types/candidate";
import type { AIProvider } from "../ai/aiProvider";
import { parseResumeWithAIResult } from "../resumeAIParser";
import { cvParserService } from "../cv-parser.service";
import { skillsIn } from "../matching/requirements";

export const reviewFields = ["name", "email", "phone", "currentRole", "skills", "experienceYears"] as const;
export type Corrections = Partial<Record<typeof reviewFields[number], string>>;
export type Helpers = { ocr?: (bytes: Buffer) => Promise<string>; provider?: AIProvider };
function localText(binary: string, args: string[], bytes: Buffer) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile(binary, args, { timeout: 30000, maxBuffer: 256000, encoding: "utf8", env: { NODE_ENV: "production", PATH: "/usr/bin:/bin" } },
      (error, text) => error ? reject(error) : resolve(text));
    child.stdin?.on("error", reject);
    child.stdin?.end(bytes);
  });
}

export async function interpret(bytes: Buffer, file: string, edits: Corrections = {}, helpers: Helpers = {}) {
  const ext = path.extname(file).toLowerCase();
  let text = "", mode = "Document";
  try {
    if (ext === ".doc" && process.platform === "darwin" && bytes.subarray(0,8).toString("hex") === "d0cf11e0a1b11ae1") {
      text = await localText("/usr/bin/textutil", ["-convert","txt","-format","doc","-stdin","-stdout"], bytes);
    } else if (ext === ".pdf" && bytes.subarray(0,5).toString() === "%PDF-" ||
               ext === ".docx" && bytes.subarray(0,4).toString("hex") === "504b0304") {
      text = await cvParserService.readLocalDocument(bytes, ext === ".pdf" ? "pdf" : "docx");
    }
  } catch { /* Retain unreadable documents for review. */ }
  if (ext === ".pdf" && text.trim().length < 60 && bytes.subarray(0,5).toString() === "%PDF-") {
    mode = "OCR";
    const binary = process.env.AGODLY_LOCAL_OCR;
    const ocr = helpers.ocr || (binary && path.isAbsolute(binary) ? (b: Buffer) => localText(binary, [], b) : undefined);
    if (ocr) text = await ocr(bytes).catch(() => "");
  }
  const tooLong = text.length > 40000;
  text = text.slice(0, 40000).trim();
  const base = cvParserService.parseIntakeText(text);
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const values = (pattern: RegExp) => lines.flatMap(line => line.match(pattern)?.[1]?.trim() || []).filter(Boolean);
  const field = (pattern: RegExp) => values(pattern)[0] || "";
  const ai = helpers.provider && text ? await parseResumeWithAIResult(text, helpers.provider, false).catch(() => null) : null;
  const backed = (v?: string) => v && text.toLowerCase().includes(v.toLowerCase()) ? v : "";
  const listed = field(/^(?:technical |key )?skills\s*[:\-]\s*(.+)/i);
  const years = field(/^(?:total |overall )?experience\s*[:\-]\s*(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)?\b/i);
  const fields = {
    name: field(/^(?:full )?name\s*:\s*(.+)/i) || backed(ai?.data.fullName) || lines[0] || "",
    email: base.email.toLowerCase(),
    phone: field(/^(?:phone|mobile|contact|tel)\s*:\s*([+\d ().-]+)/i) || base.phone,
    currentRole: field(/^(?:current role|designation|job title|role)\s*:\s*(.+)/i) || backed(ai?.data.currentRole) || backed(base.currentRole),
    skills: listed || (ai?.data.skills.filter(skill => backed(skill)) || []).join(", ") || skillsIn(text).join(", "),
    experienceYears: years
  };
  const verified: string[] = [];
  for (const key of reviewFields) {
    const value = edits[key];
    if (typeof value === "string" && value.trim() && value.length <= 500) {
      fields[key] = value.trim();
      verified.push(key);
    }
  }
  const problems: string[] = [];
  const phones = new Set(lines.filter(line => /^(?:phone|mobile|contact|tel)\s*:/i.test(line))
    .map(line => line.replace(/\D/g,"")).filter(v => v.length >= 10));
  if (phones.size > 1 && !verified.includes("phone")) problems.push("Multiple phone numbers. Confirm the primary number.");
  const manual = verified.length === reviewFields.length;
  if (!manual && (!text || text.length < 60)) problems.push("No reliable text. Check the saved original.");
  if (!manual && (tooLong || mode === "OCR" || ai?.metadata.confidence === "low")) problems.push("Confirm the extracted details.");
  if (!/^[\p{L}.'’-]+(?: [\p{L}.'’-]+){1,5}$/u.test(fields.name) || fields.name.length > 90 ||
    /\b(engineer|resume|curriculum|vitae|consultant|profile|manager|skills|developer|architect|unknown|summary|experience)\b/i.test(fields.name)) problems.push("Check full name.");
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(fields.email) || (!verified.includes("email") &&
    new Set(text.toLowerCase().match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/g)).size > 1)) problems.push("Confirm email.");
  if (!/^[+()\d .-]+$/.test(fields.phone) || !/^(?!([0-9])\1+$)\d{10,15}$/.test(fields.phone.replace(/\D/g, ""))) problems.push("Confirm phone.");
  if (!fields.currentRole || fields.currentRole.length > 100) problems.push("Check role.");
  const skills = [...new Set(fields.skills.split(/[,;|]/).map(v => v.trim()).filter(v => v && v.length <= 50))];
  if (!skills.length) problems.push("Check skills.");
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(fields.experienceYears) || Number(fields.experienceYears) > 55) problems.push("Check total experience.");
  const dates = [...text.matchAll(/\b((?:19|20)\d{2})\s*(?:to|[-–—])\s*((?:19|20)\d{2}|present)\b/gi)];
  if (!manual && dates.some(([,a,b]) => Number(a) > (Number(b) || new Date().getFullYear()) || Number(b) > new Date().getFullYear())) problems.push("Verify employment dates.");
  const projects = values(/^projects?(?: \d+)?\s*:\s*(.+)/i);
  const input: CandidateInput = {
    ...base, ...fields, skills, experienceYears: fields.experienceYears ? Number(fields.experienceYears) : null,
    currentCompany: field(/^current (?:company|employer|organisation)\s*:\s*(.+)/i) || backed(ai?.data.currentCompany) || backed(base.currentCompany),
    location: field(/^(?:current )?location\s*:\s*(.+)/i) || backed(ai?.data.location) || backed(base.location),
    education: field(/^education\s*:\s*(.+)/i) || backed(base.education),
    profileSummary: [fields.currentRole, ...projects].join(" · ").slice(0,320), keywords: skills,
    source: "ATS Bulk Upload", stage: "Identified", jobId: "",
    parsedData: { resumeText: text, parser: ai ? mode + " + AI" : mode, projects, technology: skillsIn(skills.join(", ")),
      previousCompanies: values(/^previous (?:company|employer)\s*:\s*(.+)/i),
      certifications: values(/^certifications?\s*:\s*(.+)/i), employmentDates: dates.map(m => m[0]) }
  };
  return { input, fields, verified, problems, mode };
}
