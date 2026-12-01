import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { saveProcessDraft } from "./processes";
import { websiteMotDraft } from "./templates/website-mot";
import { WEBSITE_MOT_KEY } from "./website-mot-domain";

const findStarter = () => prisma.processTemplate.findUnique({ where: { starterKey: WEBSITE_MOT_KEY }, select: { id: true } });

export async function installWebsiteMot(actorId: string, dryRun = false) {
  const existing = await findStarter();
  if (existing) return { status: "already imported; kept existing versions and edits", id: existing.id };
  if (await prisma.processRevision.findFirst({ where: { name: websiteMotDraft.name }, select: { id: true } })) {
    const installed = await findStarter();
    if (installed) return { status: "already imported; kept existing versions and edits", id: installed.id };
    throw new Error(`A group named ${websiteMotDraft.name} already exists. Review it before importing the starter.`);
  }
  if (dryRun) return { status: "would publish v1", tasks: websiteMotDraft.items.length };
  try {
    return { status: "published v1", id: await saveProcessDraft(websiteMotDraft, actorId, true, WEBSITE_MOT_KEY) };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const installed = await findStarter();
      if (installed) return { status: "already imported; kept existing versions and edits", id: installed.id };
    }
    throw error;
  }
}
