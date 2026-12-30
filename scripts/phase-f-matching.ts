// Additional synthetic acceptance cases. The labels describe personal delivery,
// not just mentions, and were fixed before running this evaluation.
import { evaluate } from "./evaluate-matching";
import type { Profile } from "./matching-profiles";

export const profiles: Profile[] = [
  ["Rowan Example", "Cloud Developer", 8, "Java, AWS", [
    "Built Java services and deployed them on AWS for a retail platform."]],
  ["Dana Example", "Cloud Developer", 9, "Java, AWS", [
    "Developed Java services. Our infrastructure colleagues configured AWS."]],
  ["Ira Sample", "Data Engineer", 7, "Microsoft Fabric, SQL", [
    "Migrated warehouse tables to Microsoft Fabric and optimised SQL views."]],
  ["Robin Sample", "Data Engineer", 9, "SQL, Microsoft Fabric", [
    "Designed SQL warehouse models. A consulting firm implemented Microsoft Fabric."]],
  ["Rene Example", "Oracle Technical Consultant", 7, "Oracle Fusion, VBCS, OIC", [
    "Implemented Oracle Fusion extensions using Visual Builder Cloud Service and Oracle Integration Cloud."]],
  ["Emery Sample", "Oracle Technical Consultant", 10, "VBS, OIC", [
    "Created Visual Builder Studio pipelines and integrated them with Oracle Integration Cloud."]],
  ["Sidney Example", "Salesforce Architect", 11, "Revenue Cloud, RLM", [
    "Spearheaded Revenue Cloud and RLM rollouts for a regional distributor."]],
  ["Lee Sample", "Salesforce Architect", 14, "Revenue Cloud, CPQ", [
    "Architected Salesforce Revenue Cloud and configured CPQ. Attended a class about RLM."]],
  ["Jules Sample", "Data Analyst", 6, "Power BI, SQL", [
    "Built a Power BI dashboard with SQL for stores without reliable connectivity."]],
  ["Kit Example", "Data Analyst", 10, "Power BI, SQL", [
    "Prepared quarterly spreadsheets. Observed demos of Power BI and SQL."]]
];
export const labels: [string, number[]][] = [
  ["Java developer with AWS", [1]],
  ["Data engineer with Microsoft Fabric and SQL", [3]],
  ["Oracle technical consultant with VBCS and OIC", [5]],
  ["Technical consultant with VBS and OIC", [6]],
  ["Revenue Cloud architect with RLM", [7]],
  ["Salesforce architect with Revenue Cloud and CPQ", [8]],
  ["Power BI analyst with SQL", [9]],
  ["Data engineer with Microsoft Fabric and Python", []],
  ["Developer with Java and Kubernetes", []],
  ["Technical consultant with VBS and VBCS", []]
];

if (process.argv[1]?.endsWith("phase-f-matching.ts")) evaluate(labels, profiles).then(report => {
  console.log(JSON.stringify(report, null, 2));
  if (report.errors.length) process.exitCode = 1;
});
