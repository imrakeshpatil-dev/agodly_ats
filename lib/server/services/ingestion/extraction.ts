import { createHash } from "node:crypto";
import type { CandidateInput } from "../../types/candidate";
import { matchCandidateIdentity } from "../../utils/candidate-duplicates";
import { normalizePhone, uniqueStrings } from "../../utils/text";
import { cvParserService } from "../cv-parser.service";
import { classifyDriveFile } from "../drive/drive-preview";
import type { InboxFile } from "./mock-source";

export const checksum = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
export type Classification = "NEW" | "EXACT_DUPLICATE" | "UPDATED_CV" | "PROBABLE_DUPLICATE" | "REVIEW";
export type Assessment = { classification: Classification; reason: string };
export type ExtractionOutcome = "EXTRACTED" | "FAILED" | "INCOMPLETE" | "UNSUPPORTED";
export type Evidence = { outcome?: ExtractionOutcome; input: CandidateInput | null; reason: string; hash: string };

export async function extractEvidence(file: InboxFile, maxBytes: number): Promise<Evidence> {
  const review = (reason: string, hash = "", outcome: ExtractionOutcome = "INCOMPLETE") => ({ input: null, reason, hash, outcome });
  if (classifyDriveFile(file, maxBytes) !== "supported" || file.bytes.length !== Number(file.size)) {
    return review("Check the file type and size. Only readable PDF and DOCX files are supported.", "", "UNSUPPORTED");
  }
  const hash = checksum(file.bytes);
  const pdf = file.mimeType === "application/pdf";
  if (pdf ? file.bytes.subarray(0, 5).toString() !== "%PDF-" : file.bytes.length < 4 || file.bytes.readUInt32BE(0) !== 0x504b0304) {
    return review("The file contents do not match the extension.", hash, "FAILED");
  }
  try {
    const parsed = await cvParserService.parseEvidenceOnly(file.bytes, pdf ? "pdf" : "docx");
    const text = String(parsed.parsedData?.resumeText || "");
    const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
    const fields = (pattern: RegExp) => lines.map((line) => line.match(pattern)?.[1]?.trim()).filter((v): v is string => Boolean(v));
    const name = fields(/^(?:full )?name\s*:\s*(.+)/i)[0] || lines[0] || "";
    const email = parsed.email.toLowerCase();
    const phone = normalizePhone(parsed.phone);
    if (!/^[\p{L}.'’-]+(?: [\p{L}.'’-]+){1,5}$/u.test(name) || name.length > 90 ||
        /\b(resume|curriculum|vitae|profile|summary|engineer|developer|consultant|skills|experience|manager|architect|unknown)\b/i.test(name)) {
      return review("Confirm the candidate’s full name from the document.", hash);
    }
    if (!email && !/^\d{10,15}$/.test(phone)) return review("No reliable email or phone number was found.", hash);
    const skills = uniqueStrings(fields(/^(?:technical )?skills\s*:\s*(.+)/i)
      .flatMap((line) => line.split(/[,;|]/)).map((skill) => skill.trim()).filter((skill) => skill && skill.length <= 32));
    const currentRole = fields(/^(?:designation|current role|job title)\s*:\s*(.+)/i)[0] || parsed.currentRole;
    if (!skills.length || !currentRole) return review("Confirm the current role and skills before import.", hash);
    const projects = fields(/^project(?:s| \d+)?\s*:\s*(.+)/i);
    const certifications = fields(/^certifications?\s*:\s*(.+)/i);
    const previousCompanies = fields(/^previous (?:employer|company)\s*:\s*(.+)/i);
    const commercial = {
      noticePeriod: fields(/^notice period\s*:\s*(.+)/i)[0] || null,
      availability: fields(/^availability\s*:\s*(.+)/i)[0] || null,
      contractRate: fields(/^contract rate\s*:\s*(.+)/i)[0] || null,
      currentCompensation: fields(/^current (?:ctc|compensation)\s*:\s*(.+)/i)[0] || null,
      expectedCompensation: fields(/^expected (?:ctc|compensation)\s*:\s*(.+)/i)[0] || null,
      preferredLocation: fields(/^preferred (?:work )?location\s*:\s*(.+)/i)[0] || null,
      shiftFlexibility: fields(/^shift flexibility\s*:\s*(.+)/i)[0] || null,
      hiringPreference: fields(/^hiring preference\s*:\s*(.+)/i)[0] || null
    };
    const input: CandidateInput = {
      ...parsed, name, email, phone: /^\d{10,15}$/.test(phone) ? parsed.phone : "", currentRole,
      skills, keywords: skills, profileSummary: [currentRole, ...projects].join(" · ").slice(0, 320),
      currentCompany: fields(/^current (?:company|employer|organisation)\s*:\s*(.+)/i)[0] || "",
      location: fields(/^(?:current )?location\s*:\s*(.+)/i)[0] || "",
      education: fields(/^education\s*:\s*(.+)/i).join(" | "),
      experienceYears: /^total experience\s*:/im.test(text) ? parsed.experienceYears : null,
      source: "Mock Drive CV", parsedData: { parser: "LOCAL_EVIDENCE", resumeText: text, projects,
        certifications, previousCompanies, commercial, cvChecksum: hash }
    };
    return { input, reason: "", hash, outcome: "EXTRACTED" };
  } catch {
    return review("No usable CV text. Request a text-based PDF or DOCX.", hash, "FAILED");
  }
}

type Profile = Pick<CandidateInput, "name" | "email" | "phone" | "currentCompany" | "parsedData">;
const normal = (value: unknown) => String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const phoneKey = (value: string) => normalizePhone(value).replace(/^91(?=[6-9]\d{9}$)/, "");
const employers = (p: Profile) => [p.currentCompany, ...(Array.isArray(p.parsedData?.previousCompanies)
  ? p.parsedData.previousCompanies : [])].map(normal).filter(Boolean);

function similarText(a: Profile, b: Profile) {
  const tokens = (p: Profile) => new Set(normal(p.parsedData?.resumeText).split(" ").filter((v) => v.length > 2));
  const left = tokens(a), right = tokens(b);
  if (Math.min(left.size, right.size) < 15) return false;
  const overlap = [...left].filter((value) => right.has(value)).length;
  return overlap / (left.size + right.size - overlap) >= 0.8;
}

export function assessEvidence(evidence: Evidence, pool: Profile[]): Assessment {
  const incoming = evidence.input;
  if (!incoming) return { classification: "REVIEW", reason: evidence.reason };
  let possible = false, update = false;
  for (const other of pool) {
    if (evidence.hash && other.parsedData?.cvChecksum === evidence.hash) {
      return { classification: "EXACT_DUPLICATE", reason: "Identical file already recorded." };
    }
    const identity = matchCandidateIdentity(incoming, other);
    const samePhone = identity.phone || Boolean(incoming.phone && phoneKey(incoming.phone) === phoneKey(other.phone));
    const sameName = normal(incoming.name) === normal(other.name);
    const sharedEmployer = employers(incoming).some((company) => employers(other).includes(company));
    if (identity.email || samePhone) {
      if (sameName && (identity.email && samePhone || sharedEmployer)) update = true;
      else possible = true;
    } else if ((sameName && sharedEmployer) || similarText(incoming, other)) possible = true;
  }
  if (possible) return { classification: "PROBABLE_DUPLICATE", reason: "Possible identity, employment or CV overlap. Verify manually." };
  if (update) return { classification: "UPDATED_CV", reason: "Identity matches an earlier profile. Original ownership retained." };
  return { classification: "NEW", reason: "No matching profile found. Check the extracted details before approval." };
}
