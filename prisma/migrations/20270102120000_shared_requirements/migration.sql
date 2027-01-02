ALTER TABLE "Job" ADD COLUMN "approvedByUserId" TEXT;
ALTER TABLE "Job" ADD COLUMN "approvedAt" DATETIME;

CREATE TABLE "RequirementSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "candidateOwnerUserId" TEXT,
    "candidateAssigneeUserId" TEXT,
    "submittedByUserId" TEXT NOT NULL,
    "submittedByName" TEXT NOT NULL,
    "emailKey" TEXT,
    "phoneKey" TEXT,
    "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RequirementSubmission_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "RequirementSubmission_jobId_candidateId_key" ON "RequirementSubmission"("jobId", "candidateId");
CREATE UNIQUE INDEX "RequirementSubmission_jobId_emailKey_key" ON "RequirementSubmission"("jobId", "emailKey");
CREATE UNIQUE INDEX "RequirementSubmission_jobId_phoneKey_key" ON "RequirementSubmission"("jobId", "phoneKey");
CREATE INDEX "RequirementSubmission_submittedByUserId_submittedAt_idx" ON "RequirementSubmission"("submittedByUserId", "submittedAt");
CREATE INDEX "RequirementSubmission_candidateId_idx" ON "RequirementSubmission"("candidateId");
