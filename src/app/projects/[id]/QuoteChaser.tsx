"use client";

import { useState, useTransition } from "react";
import { addNote } from "@/app/actions";
import { draftQuoteChaserAction } from "./chaser-action";

export default function QuoteChaser({ projectId, email, aiConfigured }: {
  projectId: string;
  email: string | null;
  aiConfigured: boolean;
}) {
  const [language, setLanguage] = useState<"en" | "cy">("en");
  const [draft, setDraft] = useState<{ subject: string; body: string }>();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [openedDraft, setOpenedDraft] = useState<{ subject: string; body: string; saved?: boolean }>();
  const [saving, startSaving] = useTransition();
  const recipient = email && /^[^\s@,;?&#]+@[^\s@,;?&#]+$/.test(email.trim()) ? email.trim() : null;
  const emailSubject = draft?.subject.replace(/[\r\n]/g, " ") ?? "";

  function saveOpenedDraft() {
    if (!openedDraft || openedDraft.saved || saving) return;
    setError("");
    const form = new FormData();
    form.set("body", `Quote chaser opened in email app\nSubject: ${openedDraft.subject}\n\n${openedDraft.body}`);
    startSaving(async () => {
      try {
        await addNote(projectId, form);
        setOpenedDraft({ ...openedDraft, saved: true });
      } catch {
        setError("Could not save the chaser note. Please try again.");
      }
    });
  }

  return (
    <details className="card card-collapse" id="client-chaser">
      <summary>Create client chaser</summary>
      <div className="stack mt">
        <div className="action-row">
          <label>Language{" "}
            <select value={language} disabled={pending} onChange={(event) => {
              setLanguage(event.target.value === "cy" ? "cy" : "en");
              setDraft(undefined);
              setError("");
            }}>
              <option value="en">English</option>
              <option value="cy">Cymraeg</option>
            </select>
          </label>
          <button type="button" className="btn btn-secondary" disabled={pending || !aiConfigured} onClick={() => {
            setError("");
            start(async () => {
              try {
                const result = await draftQuoteChaserAction(projectId, language);
                if (result.draft) setDraft(result.draft);
                else setError(result.error);
              } catch {
                setError("Could not draft a chaser. Please try again.");
              }
            });
          }}>{pending ? "Drafting…" : "Create chaser with AI"}</button>
        </div>
        {!aiConfigured && <p className="muted">Configure AI in Settings to generate a chaser.</p>}
        {error && <p role="alert">{error}</p>}
        {draft && <>
          <label className="field">Subject<input value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} /></label>
          <label className="field">Message<textarea rows={6} value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} /></label>
          <div>{recipient
            ? <a className="btn" href={`mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(draft.body)}`} onClick={() => {
              if (!saving && (openedDraft?.subject !== emailSubject || openedDraft?.body !== draft.body)) {
                setOpenedDraft({ subject: emailSubject, body: draft.body });
              }
            }}>Open email to send</a>
            : <p className="muted">Add a valid email address to the client record to open the draft in your email app.</p>}</div>
        </>}
        {openedDraft && (openedDraft.saved
          ? <p role="status">Chaser note added.</p>
          : <div><button type="button" className="btn btn-secondary" disabled={saving} onClick={saveOpenedDraft}>
            {saving ? "Saving…" : "Add opened email as a note"}
          </button></div>)}
      </div>
    </details>
  );
}
