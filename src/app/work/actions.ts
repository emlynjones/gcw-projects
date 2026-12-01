"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  createReviewedTasks,
  addTaskNote,
  createTasksFromDetails,
  deleteTask,
  saveCapacity,
  saveTask,
  suggestTasksFromDetails,
  updateTaskRow,
} from "@/modules/work/application";
import { requireWorkUser } from "@/modules/work/access";
import { getCheckpointHistory, saveCheckpoint } from "@/modules/work/checkpoints";

export type WorkResult = { error?: string; saved?: string; version?: number; warning?: string };
export type TaskSuggestionResult = { error?: string; suggestions?: string[] };
const message = (error: unknown) =>
  error instanceof ZodError
    ? error.issues.map((issue) => issue.message).join("; ")
    : error instanceof Error
      ? error.message
      : "Unable to save. Please try again.";

export async function saveTaskAction(
  _state: WorkResult,
  form: FormData,
): Promise<WorkResult> {
  try {
    const actor = await requireWorkUser();
    const spec = form.get("checkpointSpec");
    const result = await saveTask({
      ...Object.fromEntries(form),
      id: String(form.get("id") || "") || undefined,
      dependencyIds: form.getAll("dependencyIds").map(String),
      isMilestone: form.get("isMilestone") === "on",
      checkpointSpec: typeof spec === "string" ? JSON.parse(spec) : undefined,
    }, actor.id);
    revalidatePath("/work");
    revalidatePath(`/projects/${result.projectId}`);
    return { saved: result.id, version: result.version, warning: result.warning };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function saveCapacityAction(
  _state: WorkResult,
  form: FormData,
): Promise<WorkResult> {
  try {
    await requireWorkUser();
    await saveCapacity(Object.fromEntries(form));
    revalidatePath("/work");
    return { saved: "Capacity saved" };
  } catch (error) {
    return { error: message(error) };
  }
}

const refresh = (projectId: string) => {
  revalidatePath("/work");
  revalidatePath(`/projects/${projectId}`);
};

export async function addTaskNoteAction(
  taskId: string,
  body: string,
): Promise<WorkResult> {
  try {
    const user = await requireWorkUser();
    const result = await addTaskNote({ taskId, authorId: user.id, body });
    refresh(result.projectId);
    return { saved: "Note added" };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function saveCheckpointAction(input: unknown): Promise<WorkResult> {
  try {
    const actor = await requireWorkUser();
    const result = await saveCheckpoint(input, actor.id);
    refresh(result.projectId);
    return { saved: "Checkpoint saved", version: result.version };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function checkpointHistoryAction(taskId: string) {
  await requireWorkUser();
  return getCheckpointHistory(taskId);
}

export async function updateTaskRowAction(
  id: string,
  version: number,
  patch: {
    title?: string;
    status?: string;
    assigneeId?: string;
    dueDate?: string;
  },
): Promise<WorkResult> {
  try {
    await requireWorkUser();
    const result = await updateTaskRow({ id, version, patch });
    refresh(result.projectId);
    return { saved: result.id, version: result.version, warning: patch.status === "DONE" ? result.warning : undefined };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function createTaskRowAction(
  projectId: string,
  row: {
    title: string;
    status: string;
    assigneeId: string;
    dueDate: string;
  },
): Promise<WorkResult> {
  try {
    await requireWorkUser();
    const result = await saveTask({
      projectId,
      ...row,
      priority: "NORMAL",
      estimatedHours: "",
      plannedDate: "",
      plannedPeriod: "",
      sopUrl: "",
    });
    refresh(result.projectId);
    return { saved: result.id, version: result.version };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function deleteTaskAction(
  id: string,
  projectId: string,
  version: number,
): Promise<WorkResult> {
  try {
    await requireWorkUser();
    await deleteTask({ id, projectId, version });
    refresh(projectId);
    return { saved: "Task deleted" };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function convertDetailsToTasksAction(
  projectId: string,
): Promise<WorkResult> {
  try {
    await requireWorkUser();
    const { created, skipped } = await createTasksFromDetails(projectId);
    refresh(projectId);
    return {
      saved: `Created ${created} task${created === 1 ? "" : "s"}${
        skipped ? `, skipped ${skipped} already listed` : ""
      }`,
    };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function suggestTasksFromDetailsAction(
  projectId: string,
): Promise<TaskSuggestionResult> {
  try {
    await requireWorkUser();
    return { suggestions: await suggestTasksFromDetails(projectId) };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function createReviewedTasksAction(
  projectId: string,
  titles: string[],
): Promise<WorkResult> {
  try {
    await requireWorkUser();
    const { created, skipped } = await createReviewedTasks(projectId, titles);
    refresh(projectId);
    return {
      saved: `Created ${created} task${created === 1 ? "" : "s"}${
        skipped ? `, skipped ${skipped} already listed` : ""
      }`,
    };
  } catch (error) {
    return { error: message(error) };
  }
}
