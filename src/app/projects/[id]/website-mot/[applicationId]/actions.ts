"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireWorkUser } from "@/modules/work/access";
import { saveWebsiteMotReport } from "@/modules/work/website-mot";

export async function saveMotReportAction(input: unknown) {
  try {
    const reviewer = await requireWorkUser();
    const projectId = z.object({ projectId: z.string().min(1) }).parse(input).projectId;
    const id = await saveWebsiteMotReport(input, reviewer.id);
    revalidatePath(`/projects/${projectId}`);
    return { id };
  } catch (error) {
    return { error: error instanceof z.ZodError
      ? error.issues.map(issue => `${issue.path.join(" ")}: ${issue.message}`).join(". ")
      : error instanceof Error ? error.message : "Unable to save the report. Try again." };
  }
}
