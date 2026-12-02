"use client";

import { Target } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { MASTERY_NAMES } from "@/components/learning/types";

type Gap = { topicId: string; topicName: string; chapterName: string; syllabus: string | null; students: number; struggling: number; averageLevel: number };

/** Topics where the most of this mentor's students are struggling — a guide for what to re-teach. */
export default function MentorGapsPage() {
  const { data, error } = useApi<{ students: number; topics: Gap[] }>("/api/mentor/gaps");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Learning gaps"
        description="Across your students: topics with the most students struggling (level 1–2 after at least 3 answers). Open a student for their own detail."
      />
      {error ? (
        <p className="text-sm text-muted">{error}</p>
      ) : !data ? (
        <SkeletonTable rows={5} cols={4} />
      ) : data.topics.length === 0 ? (
        <EmptyState icon={Target} title="No results yet" description="Gaps appear here once your students have practice or test results on syllabus topics." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="p-3">Topic</th>
                <th className="p-3">Struggling</th>
                <th className="p-3">Students with results</th>
                <th className="p-3">Average level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.topics.map((t) => (
                <tr key={t.topicId}>
                  <td className="p-3">
                    <span className="font-medium text-ink">{t.topicName}</span>
                    <span className="block text-xs text-muted">
                      {t.chapterName}
                      {t.syllabus ? ` · ${t.syllabus}` : ""}
                    </span>
                  </td>
                  <td className="p-3 font-semibold text-ink">{t.struggling}</td>
                  <td className="p-3 text-muted">{t.students}</td>
                  <td className="p-3 text-muted">
                    {t.averageLevel} ({MASTERY_NAMES[Math.round(t.averageLevel)]})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="p-3 text-xs text-muted">{data.students} student(s) in scope.</p>
        </div>
      )}
    </div>
  );
}
