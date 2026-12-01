import { z } from "zod";
import { dateOnly } from "./domain";

export const QUESTION_TYPES = ["text", "list", "number", "date", "url", "boolean"] as const;
export const CHECK_STATES = ["UNCHECKED", "CHECKED", "UNABLE", "NA"] as const;
export const CHECK_LABELS = { UNCHECKED: "Unchecked", CHECKED: "Checked", UNABLE: "Unable to check", NA: "Not applicable" };
export const FINDINGS = ["Pass", "Advisory", "Fail"] as const;

const key = z.string().regex(/^[a-zA-Z0-9-]{1,100}$/);
const text = z.string().trim().min(1).max(2000);
const url = z.string().trim().max(2000).url().regex(/^https?:\/\//i, "Use an HTTP or HTTPS link.");

export const questionSchema = z.object({
  key,
  label: z.string().trim().min(1).max(180),
  type: z.enum(QUESTION_TYPES),
  required: z.boolean().default(false),
});

function uniqueKeys(values: { key: string }[]) {
  return new Set(values.map(value => value.key)).size === values.length;
}

export const checkpointDefinition = z.object({
  key,
  label: z.string().trim().min(1).max(180),
  instructions: z.string().trim().max(2000).default(""),
  allowNotApplicable: z.boolean().default(false),
  reportable: z.boolean().default(false),
  questions: z.array(questionSchema).max(20).default([]).refine(uniqueKeys, "Question identities must be unique."),
});

export const checkpointSpecSchema = z.object({
  evidenceRequired: z.boolean().default(false),
  checkpoints: z.array(checkpointDefinition).max(30).default([]).refine(uniqueKeys, "Checkpoint identities must be unique."),
}).refine(spec => !spec.evidenceRequired || spec.checkpoints.length > 0, "Add a checkpoint before requiring evidence.");

export type CheckpointSpec = z.infer<typeof checkpointSpecSchema>;
export type CheckpointDefinition = z.infer<typeof checkpointDefinition>;
export const emptyCheckpointSpec: CheckpointSpec = { evidenceRequired: false, checkpoints: [] };

const answerSchemas = {
  text,
  list: z.array(z.string().trim().min(1).max(500)).min(1).max(100),
  number: z.number().finite(),
  date: dateOnly,
  url,
  boolean: z.boolean(),
};

export const checkpointResult = z.object({
  state: z.enum(CHECK_STATES),
  finding: z.enum(FINDINGS).nullable(),
  reason: z.string().trim().max(1000),
  notes: z.string().trim().max(4000),
  answers: z.record(key, z.union([text, answerSchemas.list, answerSchemas.number, answerSchemas.boolean])),
});
export type CheckpointResult = z.infer<typeof checkpointResult>;
export const blankResult: CheckpointResult = { state: "UNCHECKED", finding: null, reason: "", notes: "", answers: {} };

export function validateResult(definition: CheckpointDefinition, input: unknown): CheckpointResult {
  const result = checkpointResult.parse(input);
  for (const [id, value] of Object.entries(result.answers)) {
    const question = definition.questions.find(question => question.key === id);
    if (!question) throw new Error("A question changed. Reload the checkpoint.");
    const answer = answerSchemas[question.type].safeParse(value);
    if (!answer.success) throw new Error(`Enter a valid answer for “${question.label}”.`);
    result.answers[id] = answer.data;
  }
  if (result.state === "NA" && !definition.allowNotApplicable)
    throw new Error("This checkpoint cannot be marked not applicable.");
  if ((result.state === "NA" || result.state === "UNABLE") && !result.reason)
    throw new Error("Enter a reason for this checkpoint status.");
  if (result.state !== "NA" && result.state !== "UNABLE") result.reason = "";
  if (result.finding && (!definition.reportable || result.state !== "CHECKED"))
    throw new Error("Findings apply to reportable checkpoints marked Checked.");
  return result;
}

export function evidenceGap(definition: CheckpointDefinition, result: CheckpointResult): string | null {
  if (result.state === "NA" && definition.allowNotApplicable && result.reason) return null;
  if (result.state !== "CHECKED") return CHECK_LABELS[result.state];
  const missing = definition.questions.filter(question => question.required && !Object.hasOwn(result.answers, question.key));
  return missing.length ? `Missing ${missing.map(question => question.label).join(", ")}` : null;
}

export function changesEvidence(before: CheckpointDefinition, after: CheckpointDefinition) {
  const criteria = (definition: CheckpointDefinition) => JSON.stringify({
    instructions: definition.instructions,
    allowNotApplicable: definition.allowNotApplicable,
    reportable: definition.reportable,
    questions: definition.questions
      .map(({ key, type, required }) => ({ key, type, required }))
      .sort((left, right) => left.key.localeCompare(right.key)),
  });
  return criteria(before) !== criteria(after);
}
