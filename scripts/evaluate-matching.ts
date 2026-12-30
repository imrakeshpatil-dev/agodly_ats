import { matchingProfiles, type Profile } from "./matching-profiles";
import { parseRequirements } from "../lib/server/services/matching/requirements";
import { screenCandidates } from "../lib/server/services/matching/screen";

// Independent expectations. First ID is the expected best result, others
// are suitable alternatives. IDs refer to the original document order.
export const scenarios: [string, number[]][] = [
  ["Find Oracle OPM consultants with 10+ years of experience.", [1, 2]],
  ["Find Salesforce Revenue Cloud Architects with hands-on RLM implementation.", [5, 17]],
  ["Find Oracle Fusion technical consultants with VBS, VBCS and Redwood experience.", [8]],
  ["Find Microsoft Fabric Data Engineers with seven or more years of experience.", [11, 12, 20]],
  ["Find Oracle EBS SCM functional consultants.", [15, 3]],
  ["Oracle Process Manufacturing consultant, 11 years minimum", [1]],
  ["Revenue Cloud architect\nMandatory: RLM\nPreferred: CPQ", [5, 17]],
  ["Oracle Fusion technical consultant\nMandatory: VBCS, Redwood\nPreferred: OIC", [8, 9]],
  ["MS Fabric data engineer\nMandatory: SQL and Python", [11]],
  ["Oracle E-Business Suite supply chain management technical consultant", [16]],
  ["Find Power BI analysts with SQL", [18]],
  ["Oracle OPM 10+ years\nAvailability: immediate\nLocation: Pune", [1]],
  ["Microsoft Fabric data engineer 7+ years\nRate: 160000\nShift: India\nDuration: 12 months\nModel: C2C", [11]],
  ["Data engineer with MS Fabric and 7 years\nLocation: Hyderabad", [12]],
  ["Oracle Fusion technical consultant with Visual Builder Studio, Visual Builder Cloud Service and Redwood", [8]],
  ["Oracle OPM consultant with 15+ years", []],
  ["Salesforce Revenue Cloud architect with RLM and Kubernetes", []],
  ["Oracle EBS SCM functional consultants\nMandatory: OPM", []],
  ["Microsoft Fabric data engineer with 11+ years", []],
  ["Oracle Fusion technical consultant with VBS and Redwood\nAvailability: immediate", []],
  ["Find SAP consultants with AWS", []],
  ["Microsoft Fabric data engineer with 7+ years\nModel: FTE", []]
];

export const challenge: [string, number[]][] = [
  ["Seeking an Oracle process manufacturing specialist, at least ten years overall, SQL is a plus.", [1, 2]],
  ["Data engineers with 7+ yrs overall using Microsoft Fabric. Python preferred.", [11, 12, 20]],
  ["Oracle SCM functional consultant. OPM is desirable.", [15, 3]],
  ["RLM implementation, Salesforce Revenue Cloud solution architect. CPQ optional.", [5, 17]],
  ["Oracle EBS SCM functional consultant, minimum 13 years.", [3]],
  ["Oracle Fusion technical consultant. Must have VBS and Redwood.", [8]],
  ["Staff a Microsoft Fabric Data Engineer, minimum 8 yrs, based in Pune.", [11]],
  ["Looking for hands-on Oracle OPM consultants with a decade of experience.", [1, 2]],
  ["Salesforce Revenue Cloud architects with RLM, immediate joiners only.", [5]],
  ["Find Microsoft Fabric data engineers with 7+ years of Microsoft Fabric experience.", []],
  ["Need 5 years in OPM for an Oracle consultant.", [1, 4]],
  ["Data Engineer with MS Fabric. Must have Python. 7+ years overall.", [11]],
  ["Oracle Fusion technical consultant with VBCS. VBS is not required.", [8, 9]],
  ["Oracle OPM consultants. Experience: 10+ years. Location: Hyderabad", [2]],
  ["Oracle EBS SCM functional consultant. Mandatory: OPM", []]
];

// Fresh writing samples for a separate diagnostic. Never included in the demo seed.
export const fresh: Profile[] = [
  ["Robin Demo", "Manufacturing Consultant", 12, "OPM, Inventory", [
    "Owned the Oracle Process Manufacturing rollout for two factories, from recipes through UAT."]],
  ["Micah Test", "Supply Chain Consultant", 11, "OPM, SCM", [
    "Implemented inventory management while a vendor delivered OPM."]],
  ["River Demo", "Salesforce Architect", 12, "RLM, Revenue Cloud", [
    "Configured pricing in Salesforce Revenue Cloud. Delivered RLM renewals to production."]],
  ["Lee Test", "Salesforce Architect", 11, "CPQ, RLM", [
    "Implemented Salesforce CPQ. RLM and Revenue Cloud are on my learning plan."]],
  ["Toby Demo", "Data Engineer", 9, "Microsoft Fabric, SQL", [
    "Migrated transaction history to a Microsoft Fabric lakehouse using SQL."]],
  ["Alexis Test", "Data Engineer", 12, "Microsoft Fabric, SQL", [
    "Built SQL views for a warehouse. Evaluated Microsoft Fabric as a potential replacement."]],
  ["Ash Demo", "Oracle Fusion Technical Consultant", 10, "Oracle Fusion, VBS, VBCS, Redwood", [
    "Delivered Oracle Fusion and Redwood page extensions in VBS.",
    "Responsible for VBCS form development and deployment for the finance team."]],
  ["Cory Test", "Oracle Fusion Technical Consultant", 14, "VBS, VBCS, Redwood", [
    "Implemented Oracle Fusion Redwood extensions in VBCS. VBS exposure only."]],
  ["Jamie Demo", "Oracle Functional Consultant", 12, "Oracle EBS, SCM", [
    "Rolled out Oracle EBS SCM purchasing to 25 branches."]],
  ["Remy Test", "Oracle Functional Consultant", 10, "Oracle Fusion, SCM", [
    "Delivered SCM on Oracle Fusion. No experience with EBS."]],
  ["Sydney Demo", "Data Analyst", 6, "Power BI, SQL", [
    "Automated SQL extracts and maintained Power BI dashboards."]],
  ["Sky Test", "Data Analyst", 8, "Power BI, SQL", [
    "Developed SQL reports. Shadowed the Power BI implementation team."]]
];
export const diagnostic: [string, number[]][] = [
  ["OPM consultant with 10+ years", [1]],
  ["Revenue Cloud architect with RLM", [3]],
  ["Microsoft Fabric data engineer with SQL", [5]],
  ["Oracle Fusion technical consultant with VBS, VBCS and Redwood", [7]],
  ["EBS SCM functional consultant", [9]],
  ["Power BI analyst with SQL", [11]],
  ["Data engineer with Microsoft Fabric and 10+ years", []],
  ["Oracle Fusion technical consultant with VBS and Python", []]
];

export async function evaluate(cases = scenarios, source?: Profile[]) {
  const rows = await matchingProfiles(undefined, source);
  let hits = 0, retrieved = 0, positives = 0, top = 0, empty = 0, emptyCorrect = 0;
  const errors: { query: string; expected: number[]; actual: number[] }[] = [];
  for (const [query, expected] of cases) {
    if (!expected.length) empty++;
    let result;
    try { result = screenCandidates(rows, parseRequirements(query, "standard", true), true); }
    catch { errors.push({ query, expected, actual: [] }); positives += expected.length; continue; }
    const actual = result.matches.map(m => Number(m.id.slice(7)));
    hits += actual.filter(id => expected.includes(id)).length;
    retrieved += actual.length;
    positives += expected.length;
    if (!expected.length) { if (!actual.length) emptyCorrect++; }
    else if (actual[0] === expected[0]) top++;
    if (expected[0] !== actual[0] || expected.length !== actual.length || actual.some(id => !expected.includes(id))) {
      errors.push({ query, expected, actual });
    }
  }
  return { profiles: rows.length, searches: cases.length, hits, retrieved, positives,
    precision: retrieved ? hits / retrieved : 0, recall: hits / positives, top, nonEmpty: cases.length - empty,
    emptyCorrect, empty, errors };
}

if (process.argv[1]?.endsWith("evaluate-matching.ts")) {
  const probe = process.argv.includes("--diagnostic");
  evaluate(probe ? diagnostic : process.argv.includes("--challenge") ? challenge : scenarios, probe ? fresh : undefined)
    .then(report => {
      console.log(JSON.stringify(report, null, 2));
      if (report.errors.length) process.exitCode = 1;
    });
}
