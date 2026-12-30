import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CandidateRecord } from "../lib/server/types/candidate";
import { syntheticDocx, syntheticPdf, mockFolders } from "../lib/server/services/ingestion/mock-source";
import { extractEvidence } from "../lib/server/services/ingestion/extraction";

// Synthetic source documents. No search labels, score overrides or real contact data.
export type Profile = [string, string, number, string, string[], number?, string?];
const profiles: Profile[] = [
  ["Alex Sample", "Oracle Manufacturing Consultant", 13, "Oracle OPM, SQL, SCM", [
    "Configured Oracle Process Manufacturing recipes and batch costing for three plants.",
    "Delivered Oracle OPM inventory reconciliation using SQL across four warehouses."], 8, "Pune"],
  ["Blair Example", "Oracle OPM Consultant", 10, "OPM, PL/SQL", [
    "Implemented OPM batch controls and lot genealogy at a food manufacturer."], 4, "Hyderabad"],
  ["Casey Sample", "Oracle SCM Functional Consultant", 15, "Oracle EBS, SCM, OPM", [
    "Implemented Oracle EBS SCM purchasing and warehouse replenishment.",
    "Attended OPM training only. No hands-on OPM implementation."], 11],
  ["Drew Example", "Oracle Process Manufacturing Consultant", 8, "OPM, Quality", [
    "Built OPM batch reporting and quality plans for a beverage rollout."], 6],
  ["Emery Sample", "Salesforce Revenue Cloud Architect", 12, "Revenue Cloud, RLM, CPQ", [
    "Architected Salesforce Revenue Cloud for a global subscriptions business.",
    "Implemented Revenue Lifecycle Management pricing and CPQ renewals in production."], 5, "Pune"],
  ["Finley Example", "Salesforce Solution Architect", 11, "Salesforce CPQ, RLM, Revenue Cloud", [
    "Designed Salesforce Revenue Cloud quoting and CPQ renewal flows.",
    "Observed RLM workshops without implementing RLM."], 7],
  ["Gray Sample", "Salesforce Developer", 9, "Salesforce, Revenue Cloud, RLM", [
    "Implemented Salesforce Revenue Cloud with RLM discount schedules."], 3],
  ["Harper Example", "Oracle Fusion Technical Consultant", 9, "Oracle Fusion, VBS, VBCS, Redwood, OIC", [
    "Delivered Oracle Fusion supplier extensions in Visual Builder Studio and Redwood.",
    "Built VBCS forms and OIC integrations for invoice approvals."], 5, "Bengaluru"],
  ["Indigo Sample", "Oracle Fusion Technical Consultant", 12, "Oracle Fusion, VBCS, Redwood", [
    "Developed Oracle Fusion Redwood screens with Visual Builder Cloud Service."], 7],
  ["Jules Example", "Oracle Fusion Functional Consultant", 14, "Oracle Fusion, VBS, VBCS, Redwood", [
    "Configured Oracle Fusion purchasing for a public sector rollout.",
    "Partner team implemented VBS, VBCS and Redwood."], 10],
  ["Kai Sample", "Senior Data Engineer", 10, "Microsoft Fabric, Python, SQL", [
    "Built Microsoft Fabric lakehouse pipelines for order analytics using Python and SQL.",
    "Migrated 40 warehouse feeds into Microsoft Fabric with automated validation."], 3, "Pune"],
  ["Lane Example", "Data Engineer", 7, "MS Fabric, SQL", [
    "Deployed MS Fabric ingestion pipelines with SQL for daily inventory reconciliation."], 2, "Hyderabad"],
  ["Morgan Sample", "Data Engineer", 6, "Microsoft Fabric, Python", [
    "Engineered Microsoft Fabric transformations using Python for supplier billing."], 2],
  ["Noel Example", "Data Engineer", 11, "Azure Service Fabric, Python, Microsoft Fabric", [
    "Built Azure Service Fabric applications in Python.",
    "Completed a Microsoft Fabric introductory course."], 9],
  ["Oakley Sample", "Oracle EBS SCM Functional Consultant", 12, "EBS, SCM, Purchasing", [
    "Configured Oracle E-Business Suite supply chain management for purchasing and order fulfilment.",
    "Implemented Oracle EBS SCM inventory transfers for 20 sites."], 9],
  ["Parker Example", "Oracle EBS Technical Consultant", 13, "EBS, SCM, PL/SQL", [
    "Developed Oracle EBS SCM interfaces with PL/SQL for purchasing."], 8],
  ["Quinn Sample", "Salesforce Revenue Cloud Architect", 14, "RLM, Revenue Cloud", [
    "Implemented Salesforce Revenue Cloud and RLM billing adjustments for a telecom client."], 4],
  ["Reese Example", "Data Analyst", 8, "Power BI, SQL", [
    "Built Power BI dashboards and SQL views for an operations team."]],
  ["Sage Sample", "Oracle Applications Consultant", 16, "Oracle SCM, OPM", [
    "Configured Oracle SCM planning. No OPM experience.",
    "Implemented distribution interfaces for third-party fulfilment."]],
  ["Taylor Example", "Data Engineer", 9, "Microsoft Fabric, SQL", [
    "Designed a lakehouse on Microsoft Fabric with SQL for retail demand planning."], 3]
];

export async function matchingProfiles(root?: string, source = profiles): Promise<CandidateRecord[]> {
  if (root) await mkdir(path.join(root, "resumes"), { recursive: true });
  const date = "2026-12-01T09:00:00.000Z";
  return Promise.all(source.map(async ([name, role, years, skills, projects, relevant, location], i) => {
    const id = "sample-" + (i + 1);
    const owner = mockFolders[i % 2];
    const lines = [name, id + "@example.test", "Designation: " + role, "Total experience: " + years + " years",
      "Skills: " + skills, ...projects.map(p => "Project: " + p), ...(location ? ["Location: " + location] : [])];
    if (source === profiles && relevant && i < 4 && i !== 2) lines.push("OPM experience: " + relevant + " years");
    if (source === profiles && relevant && [10, 11, 12, 19].includes(i)) lines.push("Microsoft Fabric experience: " + relevant + " years");
    const pdf = i % 4 === 1;
    const bytes = pdf ? syntheticPdf(lines) : await syntheticDocx(lines);
    const fileName = id + (pdf ? ".pdf" : ".docx");
    const file = { id, name: fileName, version: "1", bytes, size: String(bytes.length), uploadedAt: date,
      folderId: owner.folderId, uploadedByUserId: owner.ownerUserId,
      mimeType: pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
    const { input, reason } = await extractEvidence(file, 1048576);
    if (!input) throw new Error(id + " extraction failed. " + reason);
    const absolute = root ? path.join(root, "resumes", fileName) : "";
    if (absolute) await writeFile(absolute, bytes, { mode: 0o600 });
    // Separate synthetic recruiter confirmations, never inferred from a CV or used as skill evidence.
    const terms = location ? { availability: i % 2 ? "30 days" : "Immediate", confirmedAt: "2026-12-01",
      contractRate: i % 2 ? 180000 : 150000, shift: i % 2 ? "US" : "India", duration: 12, model: "C2C" } : {};
    return { ...input, id, ownerUserId: owner.ownerUserId, uploadedByUserId: owner.ownerUserId,
      assignedRecruiterId: owner.ownerUserId, recruiter: "Demo Recruiter " + (i % 2 ? "B" : "A"),
      status: "ACTIVE", stage: "Identified", duplicateOf: [], mergedInto: null, parsingStatus: "COMPLETED",
      createdAt: date, updatedAt: date, resumeUrl: absolute ? path.relative(process.cwd(), absolute) : "",
      parsedData: { ...input.parsedData, originalResume: { fileName }, terms, relevantYears: relevant ?? null,
        relevantFor: role } };
  }));
}

// Keep the executive-only monthly rates out of candidate records, downloads
// and bootstrap responses, including for the owner of the synthetic CV.
export function demoSeed(rows: CandidateRecord[]) {
  const rates: Record<string, number> = {};
  const candidates = rows.map(row => {
    const terms = { ...(row.parsedData?.terms as Record<string, unknown>) };
    if (typeof terms.contractRate === "number") rates[row.id] = terms.contractRate;
    delete terms.contractRate;
    return { ...row, parsedData: { ...row.parsedData, terms } };
  });
  return [
    { key: "mock-matching:rates", value: rates },
    { key: "candidate-store", value: JSON.parse(JSON.stringify({ candidates })) }
  ];
}
