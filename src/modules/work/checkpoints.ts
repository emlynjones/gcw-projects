import { Prisma, type TaskCheckpoint } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import {
  blankResult, changesEvidence, checkpointDefinition, checkpointResult,
  evidenceGap, validateResult, type CheckpointSpec,
} from "./checkpoint-domain";

export const checkpointView = (row: TaskCheckpoint) => ({
  id: row.id,
  retired: row.retired,
  definition: checkpointDefinition.parse(row.definition),
  result: checkpointResult.parse(row.result),
});

function taskEvidence(rows: TaskCheckpoint[]) {
  return rows.filter(row => !row.retired).map(checkpointView);
}

function snapshot(row: TaskCheckpoint): Prisma.InputJsonObject {
  return { definition: checkpointDefinition.parse(row.definition), result: checkpointResult.parse(row.result), retired: row.retired };
}

async function logChange(tx: Prisma.TransactionClient, before: TaskCheckpoint, after: TaskCheckpoint, actorId: string) {
  await tx.taskCheckpointEvent.create({
    data: { checkpointId: before.id, actorId, before: snapshot(before), after: snapshot(after) },
  });
}

export async function syncCheckpoints(
  tx: Prisma.TransactionClient, taskId: string, rows: TaskCheckpoint[], spec: CheckpointSpec, actorId: string,
) {
  const existing = new Map(rows.map(row => [row.key, row]));
  const current: TaskCheckpoint[] = [];
  for (const [position, definition] of spec.checkpoints.entries()) {
    const before = existing.get(definition.key);
    if (!before) {
      current.push(await tx.taskCheckpoint.create({ data: {
        taskId, key: definition.key, position, definition, result: blankResult,
      } }));
      continue;
    }
    existing.delete(definition.key);
    const oldDefinition = checkpointDefinition.parse(before.definition);
    const changed = before.retired || JSON.stringify(oldDefinition) !== JSON.stringify(definition);
    if (!changed && before.position === position) {
      current.push(before);
      continue;
    }
    const after = await tx.taskCheckpoint.update({ where: { id: before.id }, data: {
      definition, position, retired: false,
      ...(before.retired || changesEvidence(oldDefinition, definition) ? { result: blankResult } : {}),
    } });
    if (changed && await tx.taskCheckpointEvent.count({ where: { checkpointId: before.id } }))
      await logChange(tx, before, after, actorId);
    current.push(after);
  }
  for (const before of existing.values()) {
    if (before.retired) continue;
    const after = await tx.taskCheckpoint.update({ where: { id: before.id }, data: { retired: true } });
    if (await tx.taskCheckpointEvent.count({ where: { checkpointId: before.id } }))
      await logChange(tx, before, after, actorId);
  }
  return current;
}

export function completionWarning(status: string, required: boolean, rows: TaskCheckpoint[]) {
  if (status !== "DONE") return undefined;
  const gaps = taskEvidence(rows).filter(({ definition, result }) => evidenceGap(definition, result));
  if (!gaps.length) return undefined;
  if (required)
    throw new Error(`Evidence required for ${gaps.map(gap => gap.definition.label).join(", ")}. Resolve these checkpoints before keeping this task Done.`);
  return `Task marked Done with ${gaps.length} outstanding checkpoint${gaps.length === 1 ? "" : "s"}.`;
}

const saveInput = z.object({
  taskId: z.string().min(1),
  checkpointId: z.string().min(1),
  version: z.number().int().nonnegative(),
  result: z.unknown(),
});

export async function saveCheckpoint(input: unknown, actorId: string) {
  const value = saveInput.parse(input);
  return prisma.$transaction(async tx => {
    const task = await tx.task.findUnique({ where: { id: value.taskId }, include: { project: true, checkpoints: true } });
    if (!task || task.project.archived) throw new Error("Choose a task on an unarchived project.");
    const before = task.checkpoints.find(row => row.id === value.checkpointId && !row.retired);
    if (!before) throw new Error("This checkpoint is no longer active. Reload the task.");
    if (task.version !== value.version) throw new Error("Someone changed this task. Reload before saving.");
    const result = validateResult(checkpointDefinition.parse(before.definition), value.result);
    if (JSON.stringify(checkpointResult.parse(before.result)) === JSON.stringify(result))
      return { projectId: task.projectId, version: task.version };
    const changed = await tx.task.updateMany({ where: { id: task.id, version: value.version }, data: { version: { increment: 1 } } });
    if (!changed.count) throw new Error("Someone changed this task. Reload before saving.");
    const after = await tx.taskCheckpoint.update({ where: { id: before.id }, data: { result } });
    completionWarning(task.status, task.evidenceRequired, task.checkpoints.map(row => row.id === after.id ? after : row));
    await logChange(tx, before, after, actorId);
    return { projectId: task.projectId, version: task.version + 1 };
  });
}

const historySnapshot = z.object({ definition: checkpointDefinition, result: checkpointResult, retired: z.boolean() });

export async function getCheckpointHistory(taskId: string) {
  const events = await prisma.taskCheckpointEvent.findMany({
    where: { checkpoint: { taskId } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { actor: { select: { name: true } } },
  });
  return events.map(event => ({
    id: event.id,
    name: event.actor.name,
    at: event.createdAt.toISOString(),
    before: historySnapshot.parse(event.before),
    after: historySnapshot.parse(event.after),
  }));
}

