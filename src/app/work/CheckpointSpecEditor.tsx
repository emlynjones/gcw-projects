"use client";

import { QUESTION_TYPES, type CheckpointDefinition, type CheckpointSpec } from "@/modules/work/checkpoint-domain";

export default function CheckpointSpecEditor({ value, onChange }: {
  value: CheckpointSpec;
  onChange: (value: CheckpointSpec) => void;
}) {
  const replace = (key: string, patch: Partial<CheckpointDefinition>) =>
    onChange({ ...value, checkpoints: value.checkpoints.map(check => check.key === key ? { ...check, ...patch } : check) });

  return <details className="checkpoint-config">
    <summary>Checkpoint setup{value.checkpoints.length > 0 && ` · ${value.checkpoints.length}`}</summary>
    <div className="stack mt">
      {!!value.checkpoints.length && <label className="check-row">
        <input type="checkbox" checked={value.evidenceRequired} onChange={event => onChange({ ...value, evidenceRequired: event.target.checked })} />
        Evidence required to mark this task Done
      </label>}
      {value.checkpoints.map((check, index) => <fieldset className="checkpoint-config-item stack" key={check.key}>
        <legend>Checkpoint {index + 1}</legend>
        <label>Checkpoint name<input value={check.label} maxLength={180} onChange={event => replace(check.key, { label: event.target.value })} /></label>
        <label>Check instructions<textarea rows={2} value={check.instructions} maxLength={2000} onChange={event => replace(check.key, { instructions: event.target.value })} /></label>
        <div className="action-row">
          <label className="check-row"><input type="checkbox" checked={check.allowNotApplicable} onChange={event => replace(check.key, { allowNotApplicable: event.target.checked })} />Allow not applicable</label>
          <label className="check-row"><input type="checkbox" checked={check.reportable} onChange={event => replace(check.key, { reportable: event.target.checked })} />Record a finding grade</label>
        </div>
        {check.questions.map((question, questionIndex) => {
          const update = (patch: Partial<typeof question>) =>
            replace(check.key, { questions: check.questions.map(row => row.key === question.key ? { ...row, ...patch } : row) });
          return <div className="checkpoint-question" key={question.key}>
            <label>Question {questionIndex + 1}<input value={question.label} maxLength={180} onChange={event => update({ label: event.target.value })} /></label>
            <label>Answer type<select value={question.type} onChange={event => update({ type: event.target.value as typeof question.type })}>
              {QUESTION_TYPES.map(type => <option key={type} value={type}>{type === "boolean" ? "Yes / no" : type === "url" ? "Link" : type[0].toUpperCase() + type.slice(1)}</option>)}
            </select></label>
            <label className="check-row"><input type="checkbox" checked={question.required} onChange={event => update({ required: event.target.checked })} />Required answer</label>
            <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove question ${questionIndex + 1}`} onClick={() => replace(check.key, { questions: check.questions.filter(row => row.key !== question.key) })}>Remove</button>
          </div>;
        })}
        <div className="action-row">
          <button className="btn btn-secondary btn-sm" type="button" disabled={check.questions.length >= 20} onClick={() => replace(check.key, {
            questions: [...check.questions, { key: crypto.randomUUID(), label: "", type: "text", required: false }],
          })}>Add question</button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => {
            const checkpoints = value.checkpoints.filter(row => row.key !== check.key);
            onChange({ evidenceRequired: value.evidenceRequired && checkpoints.length > 0, checkpoints });
          }}>Remove checkpoint</button>
        </div>
      </fieldset>)}
      <div><button className="btn btn-secondary btn-sm" type="button" disabled={value.checkpoints.length >= 30} onClick={() => onChange({
        ...value, checkpoints: [...value.checkpoints, {
          key: crypto.randomUUID(), label: "", instructions: "", reportable: false, allowNotApplicable: false, questions: [],
        }],
      })}>Add checkpoint</button></div>
    </div>
  </details>;
}
