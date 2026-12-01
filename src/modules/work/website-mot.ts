import { createHash } from "node:crypto";
import { type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { FINDINGS, evidenceGap } from "./checkpoint-domain";
import { checkpointView } from "./checkpoints";
import { processFields } from "./process-domain";
import { itemFields } from "./processes";
import { NEXT_STEPS, REPORT_LIMITS, WEBSITE_MOT_KEY } from "./website-mot-domain";

const grade = z.enum(FINDINGS);
const line = (max: number) => z.string().trim().max(max).transform(value => value.replace(/\s+/g, " "));
const prose = (max: number) => line(max).pipe(z.string().min(1, "Enter a client-facing summary."));
const reportContent = z.object({
  overall: grade,
  fixed: prose(REPORT_LIMITS.fixed),
  attention: prose(REPORT_LIMITS.attention),
  scope: line(REPORT_LIMITS.scope),
  nextStep: z.enum(NEXT_STEPS),
  nextStepDetail: line(REPORT_LIMITS.nextStepDetail),
});
const selectedFinding = z.object({ checkpointId: z.string().min(1), wording: prose(REPORT_LIMITS.finding) });
const saveInput = reportContent.extend({
  projectId: z.string().min(1),
  applicationId: z.string().min(1),
  requestId: z.string().uuid(),
  token: z.string().length(64),
  findings: z.array(selectedFinding).max(REPORT_LIMITS.findings),
});
const reportSnapshot = reportContent.extend({
  schemaVersion: z.literal(1),
  client: z.string(),
  domain: z.string(),
  reviewer: z.string(),
  findings: z.array(z.object({ grade, wording: z.string() })).max(REPORT_LIMITS.findings),
});

async function readReview(db: Prisma.TransactionClient, projectId: string, applicationId: string) {
  const application = await db.processApplication.findFirst({
    where: { id: applicationId, projectId, template: { starterKey: WEBSITE_MOT_KEY } },
    include: {
      project: { select: { title: true, archived: true, client: { select: { name: true } } } },
      revision: { include: { items: { include: { dependencies: true }, orderBy: { position: "asc" } } } },
      items: { orderBy: { itemId: "asc" }, include: { task: { include: { checkpoints: {
        orderBy: [{ position: "asc" }, { id: "asc" }],
        include: { events: { select: { id: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1 } },
      } } } } },
    },
  });
  if (!application?.websiteDomain) return null;
  const applied = new Map(application.items.map(item => [item.itemId, item]));
  const expected = new Map(application.revision.items.map(item => [item.itemId, itemFields(item)]));
  for (const item of application.items)
    if (!expected.has(item.itemId)) expected.set(item.itemId, processFields.parse(item.baseline));

  const gaps: { section: string; label: string; reason: string }[] = [];
  const sections = [...expected].flatMap(([itemId, template]) => {
    const item = applied.get(itemId);
    if (!item?.task) {
      gaps.push({ section: template.title, label: "Task", reason: item ? "Removed from the project" : "Omitted when applying the template" });
      return [];
    }
    const task = item.task;
    const active = task.checkpoints.filter(row => !row.retired);
    const activeKeys = new Set(active.map(row => row.key));
    const missing = new Map(template.checkpointSpec.checkpoints.map(definition => [definition.key, definition.label]));
    for (const row of task.checkpoints)
      if (row.retired) missing.set(row.key, checkpointView(row).definition.label);
    for (const [key, label] of missing)
      if (!activeKeys.has(key)) gaps.push({ section: task.title, label, reason: "Checkpoint omitted" });

    const checkpoints = active.map(row => {
      const check = checkpointView(row);
      const gap = evidenceGap(check.definition, check.result)
        ?? (check.definition.reportable && check.result.state === "CHECKED" && !check.result.finding ? "Finding grade missing" : null);
      if (gap) gaps.push({ section: task.title, label: check.definition.label, reason: gap });
      return { ...check, eventId: row.events[0]?.id ?? null };
    });
    return [{ id: task.id, title: task.title, version: task.version, checkpoints }];
  });
  const sources = {
    revisionId: application.revisionId,
    applicationVersion: application.version,
    tasks: sections.map(({ id, version, checkpoints }) => ({
      id, version, checkpoints: checkpoints.map(({ id, eventId }) => ({ id, eventId })),
    })),
    gaps,
  };
  const client = application.project.client.name;
  const domain = application.websiteDomain;
  const token = createHash("sha256").update(JSON.stringify({ sources, client, domain })).digest("hex");
  return { domain, client, project: application.project, sections, gaps, token, sources };
}

export async function getWebsiteMotReview(projectId: string, applicationId: string) {
  return prisma.$transaction(tx => readReview(tx, projectId, applicationId));
}

export async function saveWebsiteMotReport(input: unknown, reviewerId: string) {
  const value = saveInput.parse(input);
  return prisma.$transaction(async tx => {
    const prior = await tx.websiteMotReport.findFirst({
      where: { applicationId: value.applicationId, requestId: value.requestId, application: { projectId: value.projectId } },
      select: { id: true },
    });
    if (prior) return prior.id;
    const review = await readReview(tx, value.projectId, value.applicationId);
    if (!review || review.project.archived) throw new Error("Choose an MOT on an unarchived project.");
    if (value.token !== review.token) throw new Error("MOT evidence changed. Refresh the findings before saving the report.");
    if (review.gaps.length && !value.scope) throw new Error("Describe the unchecked or excluded work in the scope note.");
    const results = new Map(review.sections.flatMap(section => section.checkpoints.map(check => [check.id, check])));
    const used = new Set<string>();
    const findings = value.findings.map(({ checkpointId, wording }) => {
      const check = results.get(checkpointId);
      if (!check?.result.finding || used.has(checkpointId)) throw new Error("Choose distinct findings with a recorded grade.");
      used.add(checkpointId);
      return { grade: check.result.finding, wording };
    });
    const reviewer = await tx.user.findUniqueOrThrow({ where: { id: reviewerId }, select: { name: true } });
    const snapshot = reportSnapshot.parse({
      ...reportContent.parse(value), schemaVersion: 1, client: review.client, domain: review.domain, reviewer: reviewer.name, findings,
    });
    const report = await tx.websiteMotReport.create({ data: {
      applicationId: value.applicationId, requestId: value.requestId, reviewerId, snapshot,
      sources: { ...review.sources, selectedCheckpointIds: [...used] },
    } });
    return report.id;
  });
}

export async function getWebsiteMotReport(projectId: string, applicationId: string, reportId: string) {
  const report = await prisma.websiteMotReport.findFirst({
    where: { id: reportId, applicationId, application: { projectId, template: { starterKey: WEBSITE_MOT_KEY } } },
    select: { snapshot: true, createdAt: true },
  });
  return report && { ...reportSnapshot.parse(report.snapshot), createdAt: report.createdAt.toISOString() };
}
