-- Preserve reviewed ad-hoc quote task plans separately from delivery tasks.
CREATE TABLE "AdhocQuoteTask" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "projectId" TEXT NOT NULL,
  "projectServiceId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "estimatedHours" REAL NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdhocQuoteTask_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AdhocQuoteTask_projectServiceId_fkey" FOREIGN KEY ("projectServiceId") REFERENCES "ProjectService" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "Task" ADD COLUMN "sourceAdhocQuoteTaskId" TEXT;
CREATE UNIQUE INDEX "Task_sourceAdhocQuoteTaskId_key" ON "Task"("sourceAdhocQuoteTaskId");
CREATE INDEX "AdhocQuoteTask_projectId_idx" ON "AdhocQuoteTask"("projectId");
CREATE INDEX "AdhocQuoteTask_projectServiceId_idx" ON "AdhocQuoteTask"("projectServiceId");
