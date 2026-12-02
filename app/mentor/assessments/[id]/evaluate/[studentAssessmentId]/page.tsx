"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { History, Sparkles, ZoomIn } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Textarea } from "@/components/ui/Textarea";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { MathText } from "@/components/assessment/MathText";
import { fetchWithToast } from "@/lib/toast";

type Attachment = { id: string; fileUrl: string; fileName: string };
type Criterion = { id: string; description: string; maxMarks: number };
type Item = {
  questionAttemptId: string;
  evaluationId: string;
  evaluationStatus: string;
  queueReason: string | null;
  maxMarks: string;
  finalMarks: string | null;
  feedback: string | null;
  rubricScores: { id: string; marks: number }[] | null;
  question: {
    id: string;
    type: string;
    text: string;
    content: { expectedAnswer?: string; rubric?: string };
    rubric: { criteria: Criterion[] } | null;
    versionNo: number | null;
    passage: string | null;
  };
  answer: { response: { text?: string }; attachments: Attachment[] } | null;
  aiEvaluation: {
    suggestedMarks: string | null;
    keyPointsFound: string[];
    missingConcepts: string[];
    incorrectConcepts: string[];
    suggestedFeedback: string | null;
    criteria: { id: string; marks: number; max: number; evidence: string }[] | null;
    confidence: string | null;
    readability: string | null;
  } | null;
  revisions: { id: string; previousMarks: string | null; newMarks: string; reason: string | null; reviewer: string; createdAt: string }[];
  reevaluation: { id: string; status: "OPEN" | "ACCEPTED"; reason: string; createdAt: string } | null;
  editable: boolean;
};

const QUEUE_LABEL: Record<string, string> = {
  REEVALUATION: "Re-check accepted — re-mark this",
  UNREADABLE: "AI couldn't read the answer",
  LOW_CONFIDENCE: "AI unsure — check carefully",
  NO_RUBRIC: "No rubric on this question",
  AI_DRAFT: "AI draft ready to review",
  MANUAL: "Needs marking",
};

export default function EvaluationWorkspacePage() {
  const { studentAssessmentId } = useParams<{ id: string; studentAssessmentId: string }>();
  const [items, setItems] = useState<Item[] | null>(null);
  const [resultStatus, setResultStatus] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const res = await fetch(`/api/mentor/evaluation-queue/${studentAssessmentId}`);
    if (!res.ok) return;
    const body = await res.json();
    setItems(body.items as Item[]);
    setResultStatus(body.resultStatus as string | null);
  }, [studentAssessmentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refetch();
  }, [refetch]);

  if (items === null) return <Skeleton className="h-96 rounded-2xl" />;

  return (
    <div>
      <PageHeader
        title="Evaluate Answers"
        description="AI drafts are checked against the rubric and flagged when unsure — you always decide the marks."
      />
      {resultStatus === "PUBLISHED" ? (
        <p className="mb-4 rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-muted">
          This result is published. Marks can only change on answers with an accepted re-check request.
        </p>
      ) : null}
      <div className="flex flex-col gap-5">
        {items.map((item) => (
          <EvaluationCard key={item.questionAttemptId} item={item} onSaved={refetch} />
        ))}
      </div>
    </div>
  );
}

function EvaluationCard({ item, onSaved }: { item: Item; onSaved: () => Promise<void> }) {
  const criteria = item.question.rubric?.criteria ?? [];
  const ai = item.aiEvaluation;
  const initialScores = Object.fromEntries(
    criteria.map((c) => [
      c.id,
      String(item.rubricScores?.find((s) => s.id === c.id)?.marks ?? ai?.criteria?.find((s) => s.id === c.id)?.marks ?? ""),
    ]),
  );
  const [scores, setScores] = useState<Record<string, string>>(initialScores);
  const [marks, setMarks] = useState<string>(String(item.finalMarks ?? ai?.suggestedMarks ?? ""));
  const [feedback, setFeedback] = useState(item.feedback ?? ai?.suggestedFeedback ?? "");
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState(item.evaluationStatus !== "FINALIZED");
  const [busy, setBusy] = useState(false);

  const finalized = item.evaluationStatus === "FINALIZED";
  const usingRubric = criteria.length > 0;
  const rubricTotal = criteria.reduce((s, c) => s + (Number(scores[c.id]) || 0), 0);
  const effectiveMarks = usingRubric ? rubricTotal : Number(marks);
  const needsReason = finalized && item.finalMarks !== null && Number(item.finalMarks) !== effectiveMarks;

  async function suggest() {
    setBusy(true);
    await fetchWithToast(`/api/evaluations/${item.evaluationId}/ai-suggest`, { method: "POST" }, { error: "Could not get an AI suggestion.", success: "AI draft ready" });
    await onSaved();
    setBusy(false);
  }

  async function save() {
    setBusy(true);
    const res = await fetchWithToast(
      `/api/evaluations/${item.evaluationId}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marks: effectiveMarks,
          feedback: feedback || undefined,
          reason: reason || null,
          rubricScores: usingRubric ? criteria.map((c) => ({ id: c.id, marks: Number(scores[c.id]) || 0 })) : null,
        }),
      },
      { error: "Could not save the marks.", success: "Marks saved" },
    );
    setBusy(false);
    if (res) {
      setEditing(false);
      setReason("");
      await onSaved();
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="outline">{item.question.type.replace(/_/g, " ")}</Badge>
            {item.question.versionNo ? <span className="text-xs text-muted">v{item.question.versionNo}</span> : null}
            {item.queueReason && !finalized ? <Badge tone={item.queueReason === "AI_DRAFT" ? "outline-lime" : "ink"}>{QUEUE_LABEL[item.queueReason]}</Badge> : null}
          </div>
          {item.question.passage ? <MathText text={item.question.passage} className="mt-2 block whitespace-pre-line rounded-xl bg-surface p-3 text-xs text-muted" /> : null}
          <MathText text={item.question.text} className="mt-2 block text-sm font-medium text-ink" />
        </div>
        <Badge tone={finalized ? "lime" : "outline"}>{finalized ? `Marked ${item.finalMarks}/${item.maxMarks}` : item.evaluationStatus.replace(/_/g, " ")}</Badge>
      </div>

      {item.reevaluation ? (
        <p className="rounded-xl border border-border px-3 py-2 text-xs text-ink">
          <strong>Re-check {item.reevaluation.status === "ACCEPTED" ? "accepted" : "requested"}:</strong> “{item.reevaluation.reason}”
        </p>
      ) : null}

      {item.question.content.expectedAnswer ? (
        <p className="rounded-xl bg-surface p-3 text-xs text-muted">
          <strong>Expected:</strong> {item.question.content.expectedAnswer}
        </p>
      ) : null}

      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Student answer</p>
        {item.answer?.response?.text ? (
          <p className="whitespace-pre-wrap rounded-xl border border-border p-3 text-sm text-ink">{item.answer.response.text}</p>
        ) : (
          <p className="text-sm text-muted-2">(no text answer)</p>
        )}
        {item.answer?.attachments.map((att) => (
          <a key={att.id} href={att.fileUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-ink underline">
            <ZoomIn className="h-3.5 w-3.5" /> View attachment: {att.fileName}
          </a>
        ))}
      </div>

      {ai ? (
        <div className="rounded-xl border border-lime/30 bg-lime-soft/40 p-4 text-xs">
          <p className="font-semibold text-ink">
            AI draft — {ai.suggestedMarks ?? "no marks"} / {item.maxMarks}
            {ai.confidence !== null ? ` · confidence ${Math.round(Number(ai.confidence) * 100)}%` : ""}
            {ai.readability && ai.readability !== "CLEAR" ? ` · readability: ${ai.readability.toLowerCase()}` : ""}
          </p>
          {ai.criteria?.length ? (
            <ul className="mt-2 flex flex-col gap-1 text-muted">
              {ai.criteria.map((c) => (
                <li key={c.id}>
                  {criteria.find((x) => x.id === c.id)?.description ?? c.id}: {c.marks}/{c.max}
                  {c.evidence ? <span className="text-muted-2"> — “{c.evidence}”</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {ai.suggestedFeedback ? <p className="mt-2 text-muted">{ai.suggestedFeedback}</p> : null}
          {ai.missingConcepts.length > 0 ? <p className="mt-1 text-muted">Missing: {ai.missingConcepts.join(", ")}</p> : null}
        </div>
      ) : item.editable && !finalized ? (
        <Button size="sm" variant="secondary-outline" className="w-fit gap-1.5" onClick={suggest} disabled={busy}>
          <Sparkles className="h-4 w-4" /> {busy ? "Thinking…" : "Get AI draft"}
        </Button>
      ) : null}

      {editing && item.editable ? (
        <div className="flex flex-col gap-3">
          {usingRubric ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted">Rubric</p>
              {criteria.map((c) => (
                <label key={c.id} className="grid grid-cols-[1fr_90px] items-center gap-2 text-sm text-ink">
                  <span>
                    {c.description} <span className="text-xs text-muted">(max {c.maxMarks})</span>
                  </span>
                  <Input
                    type="number"
                    min={0}
                    max={c.maxMarks}
                    step={0.5}
                    className="h-10"
                    value={scores[c.id] ?? ""}
                    onChange={(e) => setScores((s) => ({ ...s, [c.id]: e.target.value }))}
                    aria-label={`Marks for ${c.description}`}
                  />
                </label>
              ))}
              <p className="text-xs text-muted">
                Total: <strong className="text-ink">{rubricTotal}</strong> / {item.maxMarks}
              </p>
            </div>
          ) : (
            <label className="flex max-w-40 flex-col gap-1 text-xs font-medium text-muted">
              Marks (/ {item.maxMarks})
              <Input type="number" min={0} max={Number(item.maxMarks)} value={marks} onChange={(e) => setMarks(e.target.value)} />
            </label>
          )}
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Feedback for the student
            <Textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
          </label>
          {finalized ? (
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              Reason for the change{needsReason ? " (required)" : ""}
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Re-check: step 2 was correct, missed it on first pass" />
            </label>
          ) : null}
          <div className="flex gap-2">
            <Button variant="primary-black" className="w-fit" onClick={save} disabled={busy || effectiveMarks > Number(item.maxMarks) || (needsReason && !reason.trim())}>
              {finalized ? "Save new marks" : "Finalize marks"}
            </Button>
            {finalized ? (
              <Button variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            ) : null}
          </div>
        </div>
      ) : finalized && item.editable ? (
        <Button size="sm" variant="secondary-outline" className="w-fit" onClick={() => setEditing(true)}>
          Change marks
        </Button>
      ) : null}

      {item.revisions.length ? (
        <details className="text-xs text-muted">
          <summary className="flex cursor-pointer items-center gap-1.5">
            <History className="h-3.5 w-3.5" aria-hidden /> Marking history ({item.revisions.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {item.revisions.map((r) => (
              <li key={r.id}>
                {new Date(r.createdAt).toLocaleString()} — {r.reviewer}: {r.previousMarks ?? "–"} → {r.newMarks}
                {r.reason ? ` (“${r.reason}”)` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
}
