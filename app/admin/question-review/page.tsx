"use client";

import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Textarea } from "@/components/ui/Textarea";
import { QuestionKeyView } from "@/components/questionbank/QuestionKeyView";
import { TYPE_LABELS, type QuestionType } from "@/components/assessment/QuestionEditorForm";
import { COGNITIVE_LABEL } from "@/components/curriculum/types";
import { fetchWithToast } from "@/lib/toast";

type Version = {
  id: string;
  versionNo: number;
  type: string;
  text: string;
  content: unknown;
  explanation: string | null;
  hint: string | null;
  workedSolution: string | null;
  rubric: { criteria: { id: string; description: string; maxMarks: number }[] } | null;
  markingScheme: { partial: string } | null;
  difficultyLevel: number;
  cognitiveLevel: string;
  defaultMarks: string;
  isPYQ: boolean;
  submittedAt: string | null;
  createdBy: { id: string; name: string };
  objectives: { objective: { id: string; code: string; statement: string } }[];
  question: {
    id: string;
    subject: { name: string } | null;
    chapter: { name: string; syllabus: { classLevel: number; board: { code: string } } | null } | null;
    topic: { name: string } | null;
    reviewedVersion: { versionNo: number; text: string; content: unknown; explanation: string | null } | null;
  };
};
type Item = { version: Version; canDecide: boolean; nearDuplicates: { id: string; text: string; similarity?: number }[] };

export default function QuestionReviewPage() {
  const perms = usePermissions();
  const canReview = perms.can("questions.review");
  const [status, setStatus] = useState<"PENDING_REVIEW" | "NEEDS_CHANGES">("PENDING_REVIEW");
  const { data, error, refresh } = useApi<{ items: Item[] }>(canReview ? `/api/review/questions?status=${status}` : null);

  if (perms.loaded && !canReview) {
    return <EmptyState icon={ClipboardCheck} title="No access" description="Question review needs the “questions.review” permission (content team)." />;
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Question review"
        description="Approve questions written by others before students can get them in practice and generated tests. You can't decide on your own questions."
      />
      <div className="flex gap-2">
        <Button size="sm" variant={status === "PENDING_REVIEW" ? "primary-black" : "secondary-outline"} onClick={() => setStatus("PENDING_REVIEW")}>
          Waiting for review
        </Button>
        <Button size="sm" variant={status === "NEEDS_CHANGES" ? "primary-black" : "secondary-outline"} onClick={() => setStatus("NEEDS_CHANGES")}>
          Sent back to authors
        </Button>
      </div>
      {error ? (
        <p className="rounded-2xl border border-border bg-white p-4 text-sm text-muted">{error}</p>
      ) : !data ? (
        <SkeletonList rows={3} />
      ) : data.items.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="Nothing here" description={status === "PENDING_REVIEW" ? "No questions are waiting for review." : "No questions are waiting on their authors."} />
      ) : (
        data.items.map((item) => <ReviewCard key={item.version.id} item={item} readOnly={status !== "PENDING_REVIEW"} onDone={refresh} />)
      )}
    </div>
  );
}

function ReviewCard({ item, readOnly, onDone }: { item: Item; readOnly: boolean; onDone: () => Promise<unknown> }) {
  const { version: v, canDecide, nearDuplicates } = item;
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const previous = v.question.reviewedVersion;
  const syllabus = v.question.chapter?.syllabus;

  async function decide(decision: "APPROVE" | "REQUEST_CHANGES") {
    setBusy(true);
    const res = await fetchWithToast(
      `/api/review/question-versions/${v.id}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, note: note || null }) },
      { error: "Couldn't save the decision", success: decision === "APPROVE" ? "Approved" : "Sent back with your note" },
    );
    setBusy(false);
    if (res) await onDone();
  }

  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
      <header className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge tone="outline">{TYPE_LABELS[v.type as QuestionType] ?? v.type}</Badge>
        <span>
          {syllabus ? `${syllabus.board.code} · Class ${syllabus.classLevel} · ` : ""}
          {v.question.subject?.name ?? "No subject"} › {v.question.chapter?.name ?? "—"} › {v.question.topic?.name ?? "—"}
        </span>
        <span>· Level {v.difficultyLevel} · {COGNITIVE_LABEL[v.cognitiveLevel] ?? v.cognitiveLevel} · {Number(v.defaultMarks)} mark(s)</span>
        {v.isPYQ ? <Badge tone="outline-lime">PYQ</Badge> : null}
        <span className="ml-auto">
          v{v.versionNo} by {v.createdBy.name}
          {v.submittedAt ? ` · ${new Date(v.submittedAt).toLocaleDateString()}` : ""}
        </span>
      </header>

      <QuestionKeyView type={v.type} text={v.text} content={v.content} />

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {v.explanation ? <Detail term="Explanation">{v.explanation}</Detail> : null}
        {v.hint ? <Detail term="Hint">{v.hint}</Detail> : null}
        {v.workedSolution ? <Detail term="Worked solution">{v.workedSolution}</Detail> : null}
        {v.markingScheme ? <Detail term="Partial credit">{v.markingScheme.partial === "PROPORTIONAL" ? "Yes" : "No"}</Detail> : null}
        {v.rubric ? (
          <Detail term="Rubric">
            <ul>
              {v.rubric.criteria.map((c) => (
                <li key={c.id}>{c.description} — {c.maxMarks}</li>
              ))}
            </ul>
          </Detail>
        ) : null}
        {v.objectives.length ? (
          <Detail term="Learning objectives">
            <ul>
              {v.objectives.map(({ objective: o }) => (
                <li key={o.id}>{o.code} · {o.statement}</li>
              ))}
            </ul>
          </Detail>
        ) : null}
      </dl>

      {previous ? (
        <details className="rounded-xl bg-surface p-3 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-ink">Compare with approved v{previous.versionNo} (what students get today)</summary>
          <div className="mt-3">
            <QuestionKeyView type={v.type} text={previous.text} content={previous.content} />
          </div>
        </details>
      ) : null}

      {nearDuplicates.length ? (
        <div className="rounded-xl border border-border p-3 text-xs">
          <p className="font-medium text-ink">Similar questions already in the bank</p>
          <ul className="mt-1 flex flex-col gap-0.5 text-muted">
            {nearDuplicates.map((d) => (
              <li key={d.id}>“{d.text.slice(0, 140)}”{d.similarity ? ` — ${Math.round(d.similarity * 100)}% similar` : ""}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {readOnly ? null : canDecide ? (
        <div className="flex flex-col gap-2">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the author (required when sending back)" maxLength={2000} />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => decide("APPROVE")} disabled={busy}>Approve</Button>
            <Button size="sm" variant="secondary-outline" onClick={() => decide("REQUEST_CHANGES")} disabled={busy || !note.trim()}>
              Send back with changes
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted">You wrote this question, so another reviewer has to decide on it.</p>
      )}
    </article>
  );
}

function Detail({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{term}</dt>
      <dd className="mt-0.5 text-ink">{children}</dd>
    </div>
  );
}
