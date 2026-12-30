import { evaluate } from "./evaluate-matching";
import type { Profile } from "./matching-profiles";

// Synthetic acceptance set distinct from the demo and the Phase F samples.
// An applicant must describe personal delivery of every required technology.
export const profiles: Profile[] = [
  ["Indra Test", "Data Engineer", 8, "Microsoft Fabric, SQL", [
    "Orchestrated daily SQL imports into Microsoft Fabric without service interruption."]],
  ["Kai Test", "Data Engineer", 12, "SQL, Microsoft Fabric", [
    "Maintained SQL views while the implementation partner delivered Microsoft Fabric."]],
  ["Ali Sample", "Data Analyst", 6, "Power BI, SQL", [
    "Authored SQL views and released Power BI reports for clinics without broadband."]],
  ["Noa Sample", "Data Analyst", 7, "Power BI, SQL", [
    "Built Power BI dashboards without SQL or any database code."]],
  ["Mira Test", "Cloud Developer", 8, "Java, Kubernetes", [
    "Refactored Java services and deployed them to Kubernetes for a travel platform."]],
  ["Jess Example", "Cloud Developer", 10, "Java, Kubernetes", [
    "Developed Java services and a vendor managed Kubernetes."]],
  ["Rin Test", "Salesforce Architect", 12, "Revenue Cloud, RLM", [
    "Led Revenue Cloud delivery and launched RLM renewals."]],
  ["Sam Example", "Salesforce Architect", 15, "Revenue Cloud, RLM", [
    "Architected Revenue Cloud pricing. RLM was configured by an external consultancy."]],
  ["Francis Test", "Oracle Technical Consultant", 9, "VBCS, OIC", [
    "Shipped supplier portals using VBCS and integrated Oracle Integration Cloud APIs."]],
  ["Kris Sample", "Technical Consultant", 10, "VBS, OIC", [
    "Maintained OIC adapters and Visual Builder Studio pipelines."]],
  ["Sal Example", "Manufacturing Consultant", 14, "OPM, SCM", [
    "Implemented Oracle Process Manufacturing for two suppliers."]],
  ["Alexis Sample", "Manufacturing Consultant", 15, "OPM, SCM", [
    "Configured SCM transfers. The vendor team deployed Oracle Process Manufacturing."]]
];
export const labels: [string, number[]][] = [
  ["Microsoft Fabric data engineer with SQL", [1]],
  ["Analyst with Power BI and SQL", [3]],
  ["Java developer with Kubernetes", [5]],
  ["Revenue Cloud architect with RLM", [7]],
  ["Technical consultant with Visual Builder Cloud Service and OIC", [9]],
  ["Technical consultant with VBS and OIC", [10]],
  ["Oracle OPM consultant with 12+ years", [11]],
  ["Data engineer with Microsoft Fabric and SQL and 10+ years", []],
  ["Cloud developer with Java and Kubernetes, 9+ years", []],
  ["Oracle OPM consultant with SCM", []],
  ["Technical consultant with VBCS and VBS", []],
  ["Power BI analyst with SQL and Python", []]
];
if (process.argv[1]?.endsWith("phase-g-matching.ts")) evaluate(labels, profiles).then(report => {
  console.log(JSON.stringify(report, null, 2));
  if (report.errors.length) process.exitCode = 1;
});
