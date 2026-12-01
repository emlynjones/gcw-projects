"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CHECK_LABELS, FINDINGS } from "@/modules/work/checkpoint-domain";
import { NEXT_STEPS, REPORT_LIMITS } from "@/modules/work/website-mot-domain";
import type { getWebsiteMotReview } from "@/modules/work/website-mot";
import { saveMotReportAction } from "./actions";

type Evidence = Pick<NonNullable<Awaited<ReturnType<typeof getWebsiteMotReview>>>, "sections" | "gaps" | "token">;

export default function MotReportReview({ projectId, applicationId, evidence }: {
  projectId: string;
  applicationId: string;
  evidence: Evidence;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [requestId, setRequestId] = useState<string>();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const available = evidence.sections.flatMap(section => section.checkpoints).filter(check => check.result.finding);
  const included = available.filter(check => Object.hasOwn(selected, check.id));
  const staleCount = Object.keys(selected).length - included.length;
  return <div className="mot-review">
    <div className="stack mot-sources">
      {!!evidence.gaps.length && <section className="card mot-coverage" aria-label="Coverage gaps">
        <h2>Coverage gaps</h2>
        <p>{evidence.gaps.length} checks or tasks need to be explained in the scope note.</p>
        <details><summary>Review coverage gaps</summary>
          <ul>{evidence.gaps.map((gap, index) => <li key={index}><strong>{gap.section} · {gap.label}</strong><div>{gap.reason}</div></li>)}</ul>
        </details>
      </section>}
      <section className="card stack" aria-label="Internal findings">
        <h2>Internal findings</h2>
        <p className="muted small">Select up to {REPORT_LIMITS.findings} graded findings. Add client-facing wording for each selected finding.</p>
        {evidence.sections.map(section => <details className="checkpoint-entry" key={section.id}>
          <summary><span>{section.title}</span><span className="muted small">{section.checkpoints.filter(check => check.result.finding).length} graded</span></summary>
          <ul className="mot-evidence-list">{section.checkpoints.map(check => <li key={check.id}>
            {check.result.finding ? <label className="check-row">
              <input type="checkbox" checked={Object.hasOwn(selected, check.id)} disabled={pending || (!Object.hasOwn(selected, check.id) && included.length >= REPORT_LIMITS.findings)}
                onChange={event => {
                  const next = { ...selected };
                  if (event.target.checked) next[check.id] = "";
                  else delete next[check.id];
                  setSelected(next);
                }} />
              <span>{check.definition.label} · <strong>{check.result.finding}</strong></span>
            </label> : <div>{check.definition.label} · <span className="muted">{CHECK_LABELS[check.result.state]}</span></div>}
            {!!(Object.keys(check.result.answers).length || check.result.notes || check.result.reason) && <details>
              <summary className="small">Read evidence</summary>
              {check.result.reason && <p>{check.result.reason}</p>}
              <dl>{check.definition.questions.map(question => {
                const answer = check.result.answers[question.key];
                return answer === undefined ? null : <div key={question.key}><dt>{question.label}</dt>
                  <dd>{Array.isArray(answer) ? answer.join(", ") : typeof answer === "boolean" ? (answer ? "Yes" : "No") : answer}</dd></div>;
              })}</dl>
              {check.result.notes && <p>{check.result.notes}</p>}
            </details>}
          </li>)}</ul>
        </details>)}
        {!evidence.sections.length && <p className="muted">There are no applied checklist tasks for this MOT.</p>}
      </section>
    </div>
    <form className="card stack mot-review-form" aria-label="Client report" onSubmit={event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const key = requestId ?? crypto.randomUUID();
      if (!requestId) setRequestId(key);
      setError("");
      start(async () => {
        try {
          const result = await saveMotReportAction({
            ...values, projectId, applicationId, token: evidence.token, requestId: key,
            findings: included.map(check => ({ checkpointId: check.id, wording: selected[check.id] })),
          });
          if (result.id) router.push(`/projects/${projectId}/website-mot/${applicationId}/${result.id}`);
          else setError(result.error ?? "The report could not be saved.");
        } catch {
          setError("Could not save the report. Try again.");
        }
      });
    }}>
      <h2>Client report</h2>
      <fieldset disabled={pending} className="checkpoint-controls stack">
        <label>Overall finding<select name="overall" required defaultValue=""><option value="" disabled>Choose an overall grade</option>
          {FINDINGS.map(finding => <option key={finding}>{finding}</option>)}
        </select></label>
        <label>What was fixed<textarea name="fixed" rows={3} required maxLength={REPORT_LIMITS.fixed} /></label>
        <label>What needs attention<textarea name="attention" rows={3} required maxLength={REPORT_LIMITS.attention} /></label>
        {!!staleCount && <p role="status" className="work-warning">Some selected findings are no longer graded and will be left out.</p>}
        {!!included.length && <fieldset className="mot-selected stack"><legend>Selected findings</legend>
          {included.map(check => <label key={check.id}>{check.result.finding} · {check.definition.label}
            <textarea rows={2} required maxLength={REPORT_LIMITS.finding} value={selected[check.id]}
              onChange={event => setSelected({ ...selected, [check.id]: event.target.value })} />
          </label>)}
        </fieldset>}
        <label>Scope note{evidence.gaps.length ? " (required)" : ""}
          <textarea name="scope" rows={3} required={evidence.gaps.length > 0} maxLength={REPORT_LIMITS.scope}
            placeholder="Explain any checks outside the report’s coverage." />
        </label>
        <label>Recommended next step<select required name="nextStep" defaultValue=""><option value="" disabled>Choose next step</option>
          {NEXT_STEPS.map(step => <option key={step}>{step}</option>)}
        </select></label>
        <label>Next step details (optional)<textarea name="nextStepDetail" rows={2} maxLength={REPORT_LIMITS.nextStepDetail} /></label>
      </fieldset>
      {error && <p role="alert" className="work-warning">{error}</p>}
      <div className="action-row">
        <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save report"}</button>
        {error.includes("Refresh the findings") && <button type="button" className="btn btn-secondary" onClick={() => {
          setError("");
          router.refresh();
        }}>Refresh findings</button>}
      </div>
    </form>
  </div>;
}
