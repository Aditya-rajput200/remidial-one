"use client";

import { Bookmark, Trash2 } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { MathText } from "@/components/assessment/MathText";
import { QuestionKeyView } from "@/components/questionbank/QuestionKeyView";
import { fetchWithToast } from "@/lib/toast";

type Saved = {
  questionId: string;
  createdAt: string;
  note: string | null;
  isCorrect: boolean | null;
  question: { type: string; text: string; content: unknown; explanation: string | null; workedSolution: string | null; passage: string | null };
};

/** Questions the student saved from finished, published results — with the answer and explanation for revision. */
export default function BookmarksPage() {
  const { data, refresh } = useApi<{ bookmarks: Saved[] }>("/api/student/bookmarks");

  async function remove(questionId: string) {
    const res = await fetchWithToast(`/api/student/bookmarks?questionId=${encodeURIComponent(questionId)}`, { method: "DELETE" }, { error: "Couldn't remove it" });
    if (res) await refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Saved questions" description="Questions you saved from your results, with the answers — handy for revision." />
      {!data ? (
        <SkeletonList rows={3} />
      ) : data.bookmarks.length === 0 ? (
        <EmptyState icon={Bookmark} title="Nothing saved yet" description="On any result, tap “Save” next to a question to keep it here." />
      ) : (
        data.bookmarks.map((b) => (
          <article key={b.questionId} className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-4">
            <div className="flex items-start gap-3">
              <span className="text-xs font-medium text-muted">{b.isCorrect ? "You got this right" : "Worth another look"}</span>
              <button onClick={() => remove(b.questionId)} className="ml-auto text-muted hover:text-error" aria-label="Remove from saved">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            {b.question.passage ? <MathText text={b.question.passage} className="block whitespace-pre-line rounded-xl bg-surface p-3 text-xs text-muted" /> : null}
            <QuestionKeyView type={b.question.type} text={b.question.text} content={b.question.content} />
            {b.question.explanation ? <MathText text={b.question.explanation} className="block text-sm text-ink" /> : null}
            {b.question.workedSolution ? (
              <details className="text-sm">
                <summary className="cursor-pointer text-xs font-medium text-ink">Full solution</summary>
                <MathText text={b.question.workedSolution} className="mt-2 block whitespace-pre-line text-ink" />
              </details>
            ) : null}
          </article>
        ))
      )}
    </div>
  );
}
