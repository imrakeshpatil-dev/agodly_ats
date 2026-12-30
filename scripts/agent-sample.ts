import type { CandidateRecord } from "../lib/server/types/candidate";
import { indiaDay } from "../lib/server/services/ingestion/control-centre";
import { mockFolders } from "../lib/server/services/ingestion/mock-source";

export function sampleRecruitment(candidates: CandidateRecord[], now = new Date()) {
  const ago = (days: number) => new Date(now.getTime() - days * 86400000);
  const roles = ["Oracle OPM Consultant", "Salesforce Revenue Cloud Architect", "Oracle Fusion Technical Consultant",
    "Microsoft Fabric Data Engineer", "Oracle EBS SCM Functional Consultant", "Power BI Analyst"];
  const jobs = roles.map((title, i) => ({
    id: "sample-job-" + i, title, status: i === 5 ? "CLOSED" : "ACTIVE", visibilityScope: "ORGANIZATION",
    openings: [2, 1, 2, 3, 1, 1][i], openedAt: ago([42, 31, 23, 17, 10, 38][i]),
    createdAt: ago([42, 31, 23, 17, 10, 38][i]), assignedRecruiterId: mockFolders[i % 2].ownerUserId,
    ownerUserId: "mock-exec", createdByUserId: "mock-exec"
  }));
  const stages = ["Interview","Submitted","Client Review","Qualified","Offer","Submitted","Qualified","Interview",
    "Client Review","Identified","Interview","Submitted","Qualified","Identified","Client Review","Submitted",
    "Qualified","Pool","Identified","Identified"];
  candidates.forEach((c,i) => {
    const job = jobs[[0,0,4,0,1,1,1,2,2,2,3,3,3,3,4,4,1,5,0,3][i]];
    const age = [36,24,10,25,28,13,18,18,9,4,15,8,7,2,8,6,5,32,2,1][i];
    c.createdAt = ago(age).toISOString();
    c.stage = stages[i];
    c.jobId = job.id;
    const submitted = ["Interview", "Submitted", "Client Review", "Offer"].includes(c.stage);
    const due = [0, 2, 5, 10].includes(i) ? 1 + i % 4 : -2;
    c.parsedData = { ...c.parsedData, nextFollowUpDate: indiaDay(ago(due)),
      submissions: submitted ? [{ submissionId: "demo-sub-" + i, jobId: job.id, currentStage: c.stage,
        submissionDate: indiaDay(ago(Math.min(5, age - 1))), submittedBy: c.recruiter, submissionStatus: "Active",
        feedback: [7, 14].includes(i) ? "Client confirmed next round" : "" }] : [] };
  });
  return jobs;
}
