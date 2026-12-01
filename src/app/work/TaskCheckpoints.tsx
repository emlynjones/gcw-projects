"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CHECK_LABELS, CHECK_STATES, FINDINGS, evidenceGap, type CheckpointDefinition, type CheckpointResult,
} from "@/modules/work/checkpoint-domain";
import type { WorkData } from "@/modules/work/application";
import { checkpointHistoryAction, saveCheckpointAction } from "./actions";

type Task = WorkData["tasks"][number];
type Checkpoint = Task["checkpoints"][number];
type Answer = CheckpointResult["answers"][string];

function AnswerInput({ question, value, change }: {
  question: CheckpointDefinition["questions"][number];
  value: Answer | undefined;
  change: (value: Answer | undefined) => void;
}) {
  let input;
  if (question.type === "boolean") {
    input = <select value={value === undefined ? "" : String(value)} onChange={event => change(event.target.value ? event.target.value === "true" : undefined)}>
      <option value="">Choose…</option><option value="true">Yes</option><option value="false">No</option>
    </select>;
  } else if (question.type === "list") {
    input = <textarea rows={3} defaultValue={Array.isArray(value) ? value.join("\n") : ""} placeholder="One item per line" onChange={event => {
      const lines = event.target.value.split("\n").map(line => line.trim()).filter(Boolean);
      change(lines.length ? lines : undefined);
    }} />;
  } else if (question.type === "text") {
    input = <textarea rows={2} maxLength={2000} value={String(value ?? "")} onChange={event => change(event.target.value || undefined)} />;
  } else {
    input = <input type={question.type} step={question.type === "number" ? "any" : undefined} value={String(value ?? "")}
      onChange={event => change(event.target.value === "" ? undefined : question.type === "number" ? event.target.valueAsNumber : event.target.value)} />;
  }
  return <label>{question.label}{question.required && <span className="muted small"> · required for evidence</span>}{input}</label>;
}

function CheckpointEditor({ checkpoint, taskId, version, locked }: {
  checkpoint: Checkpoint;
  taskId: string;
  version: number;
  locked: boolean;
}) {
  const { definition } = checkpoint;
  const router = useRouter();
  const [result, setResult] = useState(checkpoint.result);
  const [sourceVersion, setSourceVersion] = useState(version);
  const [expectedVersion, setExpectedVersion] = useState(version);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState<{ error?: string; saved?: string }>({});
  const [pending, start] = useTransition();
  if (!dirty && !pending && sourceVersion !== version) {
    setResult(checkpoint.result);
    setSourceVersion(version);
    setExpectedVersion(version);
  }
  const patch = (patch: Partial<CheckpointResult>) => {
    setDirty(true);
    setNotice({});
    setResult({ ...result, ...patch });
  };
  const gap = evidenceGap(definition, checkpoint.result);

  return <details className="checkpoint-entry">
    <summary><span>{definition.label}</span><span className={gap ? "muted small" : "small"}>
      {CHECK_LABELS[checkpoint.result.state]}{checkpoint.result.finding ? ` · ${checkpoint.result.finding}` : ""}
    </span></summary>
    <form className="stack mt" onSubmit={event => {
      event.preventDefault();
      start(async () => {
        try {
          const response = await saveCheckpointAction({ taskId, checkpointId: checkpoint.id, version: expectedVersion, result });
          setNotice(response);
          if (response.saved) {
            setDirty(false);
            setExpectedVersion(response.version ?? version);
            router.refresh();
          }
        } catch {
          setNotice({ error: "Could not save this checkpoint. Try again." });
        }
      });
    }}>
      {definition.instructions && <p className="muted checkpoint-instructions">{definition.instructions}</p>}
      {gap && checkpoint.result.state === "CHECKED" && <p className="work-warning small">{gap}</p>}
      <fieldset disabled={locked || pending} className="checkpoint-controls stack">
        <div className="work-form-grid">
          <label>Check status<select value={result.state} onChange={event => {
            const state = event.target.value as CheckpointResult["state"];
            patch({ state, finding: state === "CHECKED" ? result.finding : null, reason: "" });
          }}>
            {CHECK_STATES.filter(state => state !== "NA" || definition.allowNotApplicable).map(state =>
              <option key={state} value={state}>{CHECK_LABELS[state]}</option>)}
          </select></label>
          {definition.reportable && result.state === "CHECKED" && <label>Finding grade<select value={result.finding ?? ""}
            onChange={event => patch({ finding: event.target.value as CheckpointResult["finding"] || null })}>
            <option value="">Ungraded</option>{FINDINGS.map(finding => <option key={finding}>{finding}</option>)}
          </select></label>}
        </div>
        {(result.state === "NA" || result.state === "UNABLE") && <label>Reason<textarea rows={2} required maxLength={1000} value={result.reason} onChange={event => patch({ reason: event.target.value })} /></label>}
        {definition.questions.map(question => <AnswerInput key={`${question.key}:${sourceVersion}`} question={question} value={result.answers[question.key]} change={value => {
          const answers = { ...result.answers };
          if (value === undefined || value === null) delete answers[question.key];
          else answers[question.key] = value;
          patch({ answers });
        }} />)}
        <label>Internal notes<textarea rows={2} maxLength={4000} value={result.notes} onChange={event => patch({ notes: event.target.value })} /></label>
        {!locked && <div><button className="btn btn-secondary btn-sm" disabled={!dirty}>{pending ? "Saving…" : "Save checkpoint"}</button></div>}
      </fieldset>
      {notice.error && <p role="alert" className="work-warning">{notice.error}</p>}
      {notice.saved && <p role="status" className="small">{notice.saved}</p>}
      {notice.error?.includes("Reload") && expectedVersion === version && <div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => router.refresh()}>Refresh task</button>
      </div>}
      {dirty && expectedVersion !== version && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
        setResult(checkpoint.result);
        setExpectedVersion(version);
        setSourceVersion(version);
        setDirty(false);
        setNotice({});
      }}>Use latest saved answers</button>}
    </form>
  </details>;
}

export function checkpointProgress(task: Task) {
  const count = task.checkpoints.length;
  const resolved = task.checkpoints.filter(check => !evidenceGap(check.definition, check.result)).length;
  return { count, resolved };
}

function HistoryValue({ value }: { value: Awaited<ReturnType<typeof checkpointHistoryAction>>[number]["after"] }) {
  return <div>
    <strong>{value.definition.label}</strong> · {value.retired ? "Retired" : CHECK_LABELS[value.result.state]}
    {value.result.finding ? ` · ${value.result.finding}` : ""}
    {value.result.reason && <p>Reason: {value.result.reason}</p>}
    {value.definition.instructions && <p>{value.definition.instructions}</p>}
    <ul>{value.definition.questions.map(question => {
      const answer = value.result.answers[question.key];
      return <li key={question.key}>{question.label}: {Array.isArray(answer) ? answer.join(", ") : typeof answer === "boolean" ? (answer ? "Yes" : "No") : answer ?? "Unanswered"}</li>;
    })}</ul>
    {value.result.notes && <p>{value.result.notes}</p>}
  </div>;
}

export default function TaskCheckpoints({ task, locked }: { task: Task; locked: boolean }) {
  const { count, resolved } = checkpointProgress(task);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof checkpointHistoryAction>>>([]);
  const [historyError, setHistoryError] = useState("");
  const [pending, start] = useTransition();
  if (!count && !task.hasCheckpointHistory) return null;
  return <section className="task-checkpoints stack" aria-label="Task checkpoints">
    <div>
      <h3>Checkpoints</h3>
      <p className={task.status === "DONE" && resolved < count ? "work-warning" : "muted"}>
        {resolved} of {count} resolved{task.evidenceRequired ? " · Evidence required" : ""}
      </p>
    </div>
    {task.checkpoints.map(checkpoint => <CheckpointEditor key={checkpoint.id} checkpoint={checkpoint} taskId={task.id} version={task.version} locked={locked} />)}
    {task.hasCheckpointHistory && <details onToggle={event => {
      if (event.target !== event.currentTarget || !event.currentTarget.open) return;
      start(async () => {
        setHistoryError("");
        try { setHistory(await checkpointHistoryAction(task.id)); }
        catch { setHistoryError("Could not load checkpoint history. Close and reopen to retry."); }
      });
    }}>
      <summary>Checkpoint history</summary>
      {pending && <p role="status">Loading history…</p>}
      {historyError && <p role="alert">{historyError}</p>}
      {!pending && history.map(event => <details className="checkpoint-history-entry" key={event.id}>
        <summary>{event.after.definition.label} · {event.name} · {new Date(event.at).toLocaleString("en-GB", { timeZone: "Europe/London" })}</summary>
        <div className="checkpoint-history-values">
          <div><h4>Before</h4><HistoryValue value={event.before} /></div>
          <div><h4>After</h4><HistoryValue value={event.after} /></div>
        </div>
      </details>)}
    </details>}
  </section>;
}
