ALTER TABLE "Task" ADD COLUMN "evidenceRequired" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ProcessTemplate" ADD COLUMN "starterKey" TEXT;
ALTER TABLE "ProcessItemRevision" ADD COLUMN "checkpointSpec" JSONB;
ALTER TABLE "ProcessApplication" ADD COLUMN "websiteDomain" TEXT;
CREATE UNIQUE INDEX "ProcessTemplate_starterKey_key" ON "ProcessTemplate"("starterKey");

CREATE TABLE "TaskCheckpoint" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "taskId" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "definition" JSONB NOT NULL,
  "result" JSONB NOT NULL,
  "retired" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "TaskCheckpoint_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TaskCheckpoint_taskId_key_key" ON "TaskCheckpoint"("taskId", "key");

CREATE TABLE "TaskCheckpointEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "checkpointId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "before" JSONB NOT NULL,
  "after" JSONB NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaskCheckpointEvent_checkpointId_fkey" FOREIGN KEY ("checkpointId") REFERENCES "TaskCheckpoint" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TaskCheckpointEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "TaskCheckpointEvent_checkpointId_createdAt_idx" ON "TaskCheckpointEvent"("checkpointId", "createdAt");

CREATE TABLE "WebsiteMotReport" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL,
  "reviewerId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "sources" JSONB NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WebsiteMotReport_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "ProcessApplication" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WebsiteMotReport_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "WebsiteMotReport_applicationId_requestId_key" ON "WebsiteMotReport"("applicationId", "requestId");
CREATE INDEX "WebsiteMotReport_applicationId_createdAt_idx" ON "WebsiteMotReport"("applicationId", "createdAt");
