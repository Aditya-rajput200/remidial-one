"use client";

import { useApi } from "@/lib/client/apiCache";
import { Badge } from "@/components/ui/Badge";
import { REVIEW_STATUS_LABEL, REVIEW_STATUS_TONE, type ReviewStatus } from "@/components/questionbank/reviewStatus";

type VersionRow = {
  id: string;
  versionNo: number;
  reviewStatus: ReviewStatus;
  text: string;
  createdAt: string;
  reviewNote: string | null;
  createdBy: { name: string };
  reviewedBy: { name: string } | null;
  reviewEvents: { id: string; toStatus: ReviewStatus; note: string | null; createdAt: string; actor: { name: string } }[];
  _count: { moduleQuestions: number; questionAttempts: number };
};

const EVENT_LABEL: Record<ReviewStatus, string> = {
  DRAFT: "moved back to draft",
  PENDING_REVIEW: "sent for review",
  NEEDS_CHANGES: "requested changes",
  APPROVED: "approved",
};

/** Every version of a question, newest first, with who reviewed it and where it's pinned. */
export function VersionHistory({ questionId }: { questionId: string }) {
  const { data, error } = useApi<{ versions: VersionRow[]; question: { currentVersionId: string | null; reviewedVersionId: string | null } }>(
    `/api/questions/${questionId}`,
  );
  if (error) return <p className="text-xs text-muted">{error}</p>;
  if (!data) return <p className="text-xs text-muted">Loading history…</p>;

  return (
    <ol className="flex flex-col gap-2 rounded-xl bg-surface p-3">
      {data.versions.map((v) => (
        <li key={v.id} className="flex flex-col gap-1 rounded-lg bg-white p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">v{v.versionNo}</span>
            <Badge tone={REVIEW_STATUS_TONE[v.reviewStatus]}>{REVIEW_STATUS_LABEL[v.reviewStatus]}</Badge>
            {v.id === data.question.currentVersionId ? <span className="text-muted">current</span> : null}
            {v.id === data.question.reviewedVersionId ? <span className="text-muted">· used for student practice</span> : null}
            <span className="ml-auto text-muted-2">
              {v.createdBy.name} · {new Date(v.createdAt).toLocaleDateString()}
            </span>
          </div>
          <p className="line-clamp-2 text-muted">{v.text}</p>
          {v._count.moduleQuestions || v._count.questionAttempts ? (
            <p className="text-muted-2">
              Locked: pinned by {v._count.moduleQuestions} test question(s) and {v._count.questionAttempts} student attempt(s) — edits create a new version.
            </p>
          ) : null}
          {v.reviewEvents.map((e) => (
            <p key={e.id} className="text-muted-2">
              {new Date(e.createdAt).toLocaleDateString()} — {e.actor.name} {EVENT_LABEL[e.toStatus]}
              {e.note ? `: “${e.note}”` : ""}
            </p>
          ))}
        </li>
      ))}
    </ol>
  );
}
