"use client";

import { useState } from "react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Select } from "@/components/ui/Select";
import { StatCard } from "@/components/dashboard/StatCard";
import { BarChart3, ClipboardCheck, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";

type Coverage = {
  completion: Record<string, number>;
  pendingEvaluations: number;
  openRechecks: number;
  topics: { topicId: string; topicName: string; chapterName: string; isSubtopic: boolean; reviewedByLevel: number[]; reviewed: number; inReview: number; unreviewed: number }[];
  flagged: { questionId: string; text: string; authored: number; observed: number; pValue: number; attempts: number }[];
};

/** Where the bank is thin (by topic × difficulty), which questions behave off-level, and the marking backlog. */
export default function QuestionCoveragePage() {
  const { data: list } = useApi<{ syllabi: { id: string; label: string; status: string }[] }>("/api/curriculum/syllabi");
  const [syllabusId, setSyllabusId] = useState("");
  const { data, error } = useApi<Coverage>(`/api/admin/question-coverage${syllabusId ? `?syllabusId=${syllabusId}` : ""}`, { keepPreviousData: true });

  const started = Object.values(data?.completion ?? {}).reduce((a, b) => a + b, 0);
  const finished = (data?.completion.SUBMITTED ?? 0) + (data?.completion.AUTO_SUBMITTED ?? 0);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Question coverage & quality"
        description="Aim for at least ~8 reviewed questions per topic at each difficulty the class uses; thin cells mean repeated or off-level practice."
      />
      {error ? <p className="text-sm text-muted">{error}</p> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={BarChart3} value={started ? `${Math.round((finished / started) * 100)}%` : "—"} label="Self-practice sets finished (30 days)" />
        <StatCard icon={ClipboardCheck} value={data?.pendingEvaluations ?? "—"} label="Written answers awaiting marks" />
        <StatCard icon={RotateCcw} value={data?.openRechecks ?? "—"} label="Open re-check requests" />
      </div>

      <Select aria-label="Syllabus" value={syllabusId} onChange={(e) => setSyllabusId(e.target.value)} className="max-w-xl">
        <option value="">Choose a syllabus to see coverage…</option>
        {(list?.syllabi ?? []).map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
            {s.status === "DRAFT" ? " (draft)" : ""}
          </option>
        ))}
      </Select>

      {syllabusId && !data ? <SkeletonTable rows={6} cols={7} /> : null}
      {syllabusId && data?.topics.length ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="p-3">Topic</th>
                {[1, 2, 3, 4, 5].map((l) => (
                  <th key={l} className="p-3 text-center">L{l}</th>
                ))}
                <th className="p-3 text-center">In review</th>
                <th className="p-3 text-center">Unreviewed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.topics.map((t) => (
                <tr key={t.topicId}>
                  <td className={cn("p-3", t.isSubtopic && "pl-8")}>
                    <span className="text-ink">{t.topicName}</span>
                    <span className="block text-xs text-muted">{t.chapterName}</span>
                  </td>
                  {t.reviewedByLevel.map((n, i) => (
                    <td key={i} className={cn("p-3 text-center font-medium", n === 0 ? "bg-error-soft text-error" : n < 8 ? "bg-surface text-ink" : "bg-lime-soft/50 text-ink")}>
                      {n}
                    </td>
                  ))}
                  <td className="p-3 text-center text-muted">{t.inReview}</td>
                  <td className="p-3 text-center text-muted">{t.unreviewed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {syllabusId && data?.flagged.length ? (
        <section className="rounded-2xl border border-border bg-white p-4">
          <h2 className="mb-2 text-sm font-semibold text-ink">Questions behaving off-level (≥ 30 attempts)</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {data.flagged.map((q) => (
              <li key={q.questionId}>
                <span className="text-ink">{q.text}</span>
                <span className="block text-xs text-muted">
                  Authored level {q.authored}, behaves like level {q.observed} ({Math.round(q.pValue * 100)}% correct over {q.attempts} attempts)
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
