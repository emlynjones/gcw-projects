import { PrismaClient } from "@prisma/client";
import { readFile } from "node:fs/promises";

const db = new PrismaClient();
const columns = [
  ["Task", "evidenceRequired"],
  ["ProcessItemRevision", "checkpointSpec"],
  ["ProcessTemplate", "starterKey"],
  ["ProcessApplication", "websiteDomain"],
];
const newTables = ["TaskCheckpoint", "TaskCheckpointEvent", "WebsiteMotReport"];
try {
  await db.$transaction(async tx => {
    const tables = await tx.$queryRaw`SELECT name FROM sqlite_master WHERE type = 'table'`;
    if (!tables.some(table => table.name === "Task")) {
      console.log("[checkpoints] Fresh database; schema sync will create checkpoints.");
      return;
    }
    const present = await Promise.all(columns.map(async ([table, column]) => {
      const fields = await tx.$queryRawUnsafe(`PRAGMA table_info("${table}")`);
      return fields.some(field => field.name === column);
    }));
    present.push(...newTables.map(name => tables.some(table => table.name === name)));
    if (present.every(Boolean)) {
      console.log("[checkpoints] Checkpoint schema already installed.");
      return;
    }
    if (present.some(Boolean)) throw new Error("Partial checkpoint schema found; inspect before continuing.");
    const sql = await readFile(new URL("../prisma/upgrades/20261201_task_checkpoints.sql", import.meta.url), "utf8");
    for (const statement of sql.split(";").map(value => value.trim()).filter(Boolean))
      await tx.$executeRawUnsafe(statement);
    if ((await tx.$queryRawUnsafe("PRAGMA foreign_key_check")).length)
      throw new Error("Foreign-key check failed; checkpoint upgrade rolled back.");
    console.log("[checkpoints] Checkpoint schema installed.");
  });
} finally {
  await db.$disconnect();
}
