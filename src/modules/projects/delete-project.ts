import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";

export async function removeProject(projectId: string) {
  try {
    await prisma.$transaction(async tx => {
      const [evidence, reports] = await Promise.all([
        tx.taskCheckpointEvent.count({ where: { checkpoint: { task: { projectId } } } }),
        tx.websiteMotReport.count({ where: { application: { projectId } } }),
      ]);
      if (evidence || reports) throw new Error("Archive this project to preserve its checkpoint evidence and reports.");
      await tx.project.delete({ where: { id: projectId } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003")
      throw new Error("Archive this project to preserve its linked records.");
    throw error;
  }
}

export async function projectHasAuditRecords(projectId: string) {
  const [evidence, reports] = await Promise.all([
    prisma.taskCheckpointEvent.count({ where: { checkpoint: { task: { projectId } } } }),
    prisma.websiteMotReport.count({ where: { application: { projectId } } }),
  ]);
  return evidence > 0 || reports > 0;
}
