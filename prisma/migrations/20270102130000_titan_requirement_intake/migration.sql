CREATE TABLE "RequirementEmailSource" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT,
    "fingerprint" TEXT,
    "clientReferenceKey" TEXT,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "sender" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "messageId" TEXT,
    "mailbox" TEXT NOT NULL,
    "folder" TEXT NOT NULL,
    "uidValidity" TEXT NOT NULL,
    "uid" TEXT NOT NULL,
    "receivedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RequirementEmailSource_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "RequirementEmailSource_fingerprint_key" ON "RequirementEmailSource"("fingerprint");
CREATE UNIQUE INDEX "RequirementEmailSource_clientReferenceKey_key" ON "RequirementEmailSource"("clientReferenceKey");
CREATE INDEX "RequirementEmailSource_jobId_idx" ON "RequirementEmailSource"("jobId");
CREATE INDEX "RequirementEmailSource_status_createdAt_idx" ON "RequirementEmailSource"("status", "createdAt");
