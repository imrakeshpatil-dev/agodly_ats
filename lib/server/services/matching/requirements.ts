import { AppError } from "../../middleware/error.middleware";

// Product aliases are intentionally narrow. In particular, VBS and VBCS are
// different, and Azure Service Fabric is not Microsoft Fabric.
const dictionary: Record<string, RegExp> = {
  OPM: /\b(?:opm|oracle process manufacturing)\b/i,
  "Oracle Fusion": /\boracle fusion\b/i,
  EBS: /\b(?:ebs|e[- ]business suite)\b/i,
  SCM: /\b(?:scm|supply chain management)\b/i,
  VBS: /\b(?:vbs|visual builder studio)\b/i,
  VBCS: /\b(?:vbcs|visual builder cloud service)\b/i,
  Redwood: /\bredwood\b/i, OIC: /\b(?:oic|oracle integration cloud)\b/i,
  "Revenue Cloud": /\brevenue cloud\b/i,
  RLM: /\b(?:rlm|revenue lifecycle management)\b/i,
  CPQ: /\bcpq\b/i,
  "Microsoft Fabric": /\b(?:ms|microsoft) fabric\b/i,
  "Power BI": /\bpower\s?bi\b/i, Snowflake: /\bsnowflake\b/i,
  Python: /\bpython\b/i, "PL/SQL": /\bpl\/sql\b/i, SQL: /(?<!pl\/)\bsql\b/i,
  Java: /\bjava\b/i, AWS: /\baws\b/i, Kubernetes: /\bkubernetes\b/i, SAP: /\bsap\b/i,
  Salesforce: /\bsalesforce\b/i, Oracle: /\boracle\b/i
};
export function skillsIn(text: string, includeVendors = false) {
  const found = Object.keys(dictionary).filter(key => dictionary[key].test(text));
  if (includeVendors) return found;
  return found.filter(key => !(key === "Oracle" && found.some(s => ["OPM", "Oracle Fusion", "EBS", "OIC"].includes(s))) &&
    !(key === "Salesforce" && found.some(s => ["Revenue Cloud", "RLM", "CPQ"].includes(s))));
}

const roles: Record<string, RegExp> = {
  Architect: /\barchitects?\b/i, "Data Engineer": /\bdata engineers?\b/i,
  "Technical Consultant": /\btechnical consultants?\b/i,
  "Functional Consultant": /\bfunctional consultants?\b/i, Developer: /\bdevelopers?\b/i,
  Analyst: /\banalysts?\b/i, Consultant: /\bconsultants?\b/i
};
export const roleFits = (title: string, role: string) => !role || roles[role].test(title);
export const weights = {
  standard: [35, 25, 20, 10, 10],
  implementation: [35, 25, 30, 5, 5],
  leadership: [35, 20, 15, 20, 10]
};
export const terms = ["rate", "availability", "shift", "location", "duration", "model"] as const;
export type Term = typeof terms[number];
export type Requirements = ReturnType<typeof parseRequirements>;
const numbers = ["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve"];
const invalid = (message: string) => { throw new AppError(message, 400); };

export function parseRequirements(text: string, rubric: string, canSeeRate: boolean) {
  if (!text.trim() || text.length > 12000) invalid("Enter a requirement of up to 12,000 characters.");
  if (!Object.hasOwn(weights, rubric)) invalid("Choose a scoring profile.");
  const constraints: Partial<Record<Term,string>> = {};
  const technical: string[] = [], optional: string[] = [];
  const clauses = text.replace(/\b(?:a|one) decade\b/gi, "10 years")
    .replace(/\b(?:immediate joiners? only|immediate availability required)\b/gi, "\nAvailability: Immediate\n")
    .replace(/\bbased in ([a-zA-Z ]+)(?=[.,;\n]|$)/gi, "\nLocation: $1\n")
    .split(/[\n;]+|[.!?](?:\s+|$)|,\s*(?=(?:location|availability|shift|duration|rate|model)\s*:)/i);
  for (const line of clauses.map(s => s.trim()).filter(Boolean)) {
    const field = line.match(/^(?:mandatory\s+)?(rate|availability|shift|location|duration|(?:hiring )?model)\s*:\s*(.*)$/i);
    if (field) {
      const key = field[1].toLowerCase().replace("hiring ", "") as Term;
      const value = field[2].trim();
      if (key === "rate" && !canSeeRate) throw new AppError("Rate checks require executive access.", 403);
      if (!value || value.length > 64 || constraints[key] ||
        (key === "rate" && !/^(?:₹|inr)?\s*\d[\d,]*(?:\s*\/month)?$/i.test(value)) ||
        (key === "duration" && !/^\d+\s*months?$/i.test(value)) ||
        (key === "availability" && !/^(?:immediate|\d+\s*days?)$/i.test(value))) {
        invalid("Check the " + key + " requirement. Use one value per field.");
      }
      constraints[key] = value;
      continue;
    }
    // Both "Preferred: Python" and "Python is a plus" are common.
    const trailing = line.match(/(?:^|,\s*|\s+with\s+)([^,]+?)\s+(?:is\s+)?(a plus|desirable|optional|preferred|not required)$/i);
    if (trailing && skillsIn(trailing[1]).length) {
      const prefix = line.slice(0, trailing.index);
      if (prefix) technical.push(prefix);
      if (trailing[2].toLowerCase() !== "not required") optional.push(trailing[1]);
      continue;
    }
    const [required, preferred] = line.split(/\b(?:preferred|nice[- ]to[- ]have|bonus)\s*:?\s*/i, 2);
    if (preferred) optional.push(preferred);
    const explicit = required.match(/\b(?:mandatory(?: skills)?|must[- ]haves?|required skills|must (?:have|know|include))\s*:?\s*(.+)/i);
    if (explicit) {
      for (const item of explicit[1].split(/,|\band\b|[&+]/i).map(s => s.trim()).filter(Boolean)) {
        const remainder = Object.values(dictionary).reduce((s, re) => s.replace(re, " "), item)
          .replace(/\b(?:hands[- ]on|experience|implementation|in|with|and|oracle|salesforce)\b/gi, " ");
        if (!skillsIn(item).length || /[a-z0-9]/i.test(remainder)) {
          invalid("Unrecognised mandatory item “" + item.slice(0, 70) + "”. Use supported skills and put commercial limits on separate lines.");
        }
      }
    }
    technical.push(required);
  }
  const body = technical.join("\n");
  const mandatory = skillsIn(body);
  if (!mandatory.length) invalid("No supported technical skills found. Add a mandatory skills line or try an example.");
  const preferred = skillsIn(optional.join(" ")).filter(s => !mandatory.includes(s));
  const role = Object.keys(roles).find(key => roles[key].test(body)) || "";
  const normalized = body.toLowerCase().replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,
    word => String(numbers.indexOf(word)));
  const years = normalized.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:\+|or more|and above|plus|[-–]\s*\d+)?\s*(?:years?|yrs?)\b/);
  const yearContext = years ? normalized.slice((years.index || 0) + years[0].length) : "";
  const skillYears = yearContext.match(/^\s+(?:of experience in|in|of|using|working with)\s+([^\n,.]+)/);
  const experienceSkill = skillYears ? skillsIn(skillYears[1])[0] : undefined;
  const minYears = Number(years?.[1] || 0);
  return { mandatory, preferred, role, minYears, experienceSkill, constraints, rubric, weights: weights[rubric as keyof typeof weights] };
}
