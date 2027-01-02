CREATE TABLE "RequirementSheetSource" (
  "reqId" TEXT NOT NULL PRIMARY KEY,
  "jobId" TEXT,
  "rowNumber" INTEGER,
  "imported" BOOLEAN NOT NULL DEFAULT false,
  "original" JSONB NOT NULL,
  "latest" JSONB NOT NULL,
  "issue" TEXT NOT NULL DEFAULT '',
  "updatedAt" DATETIME NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RequirementSheetSource_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RequirementSheetSource_jobId_key" ON "RequirementSheetSource"("jobId");
