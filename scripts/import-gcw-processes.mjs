import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// Trusted local operator adapter, not a network endpoint. Require an explicit
// staff identity for revision attribution and an explicit database destination.
const args = process.argv.slice(2);
const actorIndex = args.indexOf("--actor-id");
const actorId = actorIndex >= 0 ? args[actorIndex + 1] : undefined;
const dryRun = args.includes("--dry-run");
const websiteMot = args.includes("--website-mot");
if (!process.env.DATABASE_URL || !actorId || actorId.startsWith("--")) {
  throw new Error("Set DATABASE_URL and pass --actor-id <local-staff-user-id> [--dry-run] [--website-mot].");
}

// Load the existing TypeScript application operations without generating or
// editing JavaScript files. This is an operator tool; TypeScript is a dev dependency.
const require = createRequire(import.meta.url);
require.extensions[".ts"] = (module, filename) => {
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: filename,
  });
  module._compile(outputText, filename);
};
const { prisma } = require("../src/lib/prisma.ts");
const { processDraft } = require("../src/modules/work/process-domain.ts");
const { saveProcessDraft, saveWorkType } = require("../src/modules/work/processes.ts");

try {
  const actor = await prisma.user.findUnique({ where: { id: actorId } });
  if (!actor || !["admin", "staff"].includes(actor.role)) throw new Error("A local staff or admin user is required.");
  if (websiteMot) {
    const { installWebsiteMot } = require("../src/modules/work/install-website-mot.ts");
    console.log(JSON.stringify({ dryRun, ...(await installWebsiteMot(actor.id, dryRun)) }, null, 2));
  } else await importGeneric(actor);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Process import failed.");
  process.exitCode = 1;
} finally { await prisma.$disconnect(); }

async function importGeneric(actor) {
  const source = JSON.parse(readFileSync(fileURLToPath(new URL("../src/modules/work/templates/gcw-project.json", import.meta.url)), "utf8"));
  let workType = await prisma.workType.findUnique({ where: { name: source.workType } });
  if (workType?.archived) throw new Error("The Website work type is archived. Restore or review it before importing.");
  const plans = [];
  for (const group of source.groups) {
    const items = group.tasks.map(([title, completionCriteria], index) => ({
      // Stable source identity survives group/task renames and later removal.
      itemId: `gcw-generic-${group.key}-${String(index + 1).padStart(2, "0")}`,
      title, completionCriteria, description: "", sopUrl: null,
      priority: "NORMAL", estimatedHours: null, isMilestone: false, dependencyIds: [],
    }));
    const draft = processDraft.parse({ editVersion: 0, name: group.name, description: group.description,
      changeSummary: "Initial GCW generic project checklist supplied by Emlyn.", items,
      rules: [{ projectType: "PROJECT", stage: group.stage, workTypeId: workType?.id ?? null }],
    });
    const identities = await prisma.processItem.findMany({ where: { id: { in: items.map(item => item.itemId) } } });
    const owners = [...new Set(identities.map(item => item.templateId))];
    if (owners.length > 1) throw new Error(`Source identities for ${group.name} belong to multiple groups. Review before importing.`);
    if (!owners.length && await prisma.processRevision.findFirst({ where: { name: group.name } }))
      throw new Error(`A group named ${group.name} already exists without this source identity. Review it before importing.`);
    plans.push({ draft, existingId: owners[0] ?? null });
  }
  if (!dryRun && plans.some(plan => !plan.existingId) && !workType)
    workType = await saveWorkType({ name: source.workType, archived: false });

  const results = [];
  for (const { draft, existingId } of plans) {
    if (existingId) {
      results.push({ group: draft.name, status: "already imported; kept existing version and edits", id: existingId });
    } else if (dryRun) {
      results.push({ group: draft.name, status: "would publish v1", tasks: draft.items.length, stage: draft.rules[0].stage });
    } else {
      const id = await saveProcessDraft({ ...draft, rules: draft.rules.map(rule => ({ ...rule, workTypeId: workType.id })) }, actor.id, true);
      results.push({ group: draft.name, status: "published v1", tasks: draft.items.length, id });
    }
  }
  console.log(JSON.stringify({ dryRun, workType: source.workType, results }, null, 2));
}
