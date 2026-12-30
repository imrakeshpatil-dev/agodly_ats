// Fixed developer-labelled checks, separate from the earlier regression cases.
// Run without an external provider or a candidate database.
import { evaluate } from "./evaluate-matching";
import { matchingProfiles, type Profile } from "./matching-profiles";
import { parseRequirements } from "../lib/server/services/matching/requirements";
import { screenCandidates } from "../lib/server/services/matching/screen";

export const profiles: Profile[] = [
  ["Rae Test","Data Engineer",8,"Python, Snowflake",["Built Python ingestion pipelines for Snowflake reporting."]],
  ["Milo Test","Data Engineer",12,"Python, Snowflake",["Developed Python ingestion scripts. A separate team managed Snowflake."]],
  ["Kian Test","Cloud Developer",7,"Java, AWS",["Migrated Java applications to AWS for a shipping company."]],
  ["Asha Test","Cloud Developer",9,"Java, AWS",["Built Java services. AWS training only."]],
  ["Isha Test","Technical Consultant",8,"Oracle Fusion, Redwood",["Configured Oracle Fusion procurement and delivered Redwood pages."]],
  ["Meera Test","Technical Consultant",10,"Oracle Fusion, Redwood",["Delivered Oracle Fusion workflows. Redwood was implemented by a partner."]],
  ["Ren Sample","Data Analyst",6,"SQL, Power BI",["Designed SQL reporting views and built Power BI dashboards."]],
  ["Casey Test","Data Analyst",9,"PL/SQL, Power BI",["Maintained PL/SQL packages and delivered Power BI reports."]],
  ["Teo Test","Salesforce Architect",11,"CPQ, RLM",["Architected Salesforce CPQ quotes and delivered RLM subscriptions."]],
  ["Dee Test","Salesforce Architect",15,"CPQ, RLM",["Implemented Salesforce CPQ. My team handled RLM."]]
];
export const labels: [string, number[]][] = [
  ["Data engineer with Python and Snowflake",[1]], ["Java developer with AWS",[3]],
  ["Oracle Fusion technical consultant with Redwood",[5]], ["Analyst with SQL and Power BI",[7]],
  ["Salesforce architect with CPQ and RLM",[9]], ["Analyst with PL/SQL and Power BI",[8]],
  ["Python and Snowflake data engineer, 10+ years",[]], ["Java developer with AWS and Kubernetes",[]],
  ["Technical consultant with Oracle Fusion, Redwood and VBCS",[]], ["Salesforce architect with CPQ and RLM, 12+ years",[]]
];

async function run() {
  const report = await evaluate(labels,profiles);
  console.log(JSON.stringify(report));
  // Repeated profiles measure CPU work only, never precision or recall.
  const base = await matchingProfiles(undefined,profiles);
  const rows = Array.from({length:1000},(_,i)=>({...base[i%base.length],id:"load-"+i}));
  const times = [];
  for (let i=0; i<20; i++) {
    const start = performance.now();
    const result = screenCandidates(rows,parseRequirements(labels[i%labels.length][0],"standard",true),true);
    if (result.searched !== rows.length) throw Error("Incomplete search");
    times.push(performance.now()-start);
  }
  times.sort((a,b)=>a-b);
  console.log("20 in-memory searches of 1,000 rows, ms p50 / p95",Math.round(times[9]),Math.round(times[18]));
  if (report.errors.length) process.exitCode = 1;
}
if (process.argv[1]?.endsWith("phase-h-matching.ts")) run().catch(error => { console.error(error); process.exitCode = 1; });
