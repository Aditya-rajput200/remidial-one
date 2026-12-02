"use client";

import { useState } from "react";
import { BookOpen, GraduationCap } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/cn";
import { MasteryBadge } from "@/components/learning/MasteryBadge";
import { useStartSet } from "@/components/learning/useStartSet";
import type { LearningSummary } from "@/components/learning/types";

type Options = {
  hasProfile: boolean;
  subjects: {
    subjectId: string;
    subjectName: string;
    syllabusReady: boolean;
    chapters: { id: string; name: string; questionCount: number; topics: { id: string; name: string; parentTopicId: string | null; questionCount: number }[] }[];
  }[];
};

/**
 * Syllabus explorer (§B12): the student's own syllabus, chapter by chapter,
 * with mastery per topic and a one-tap practice set for any topic that has
 * reviewed questions.
 */
export default function SyllabusExplorerPage() {
  const { data: options, error } = useApi<Options>("/api/student/practice/options");
  const { data: learning } = useApi<LearningSummary>("/api/learning/me");
  const [subjectId, setSubjectId] = useState("");
  const { start, starting } = useStartSet();

  if (error) return <EmptyState icon={BookOpen} title="Syllabus not available" description={error} />;
  if (!options) return <SkeletonList rows={5} />;
  if (!options.hasProfile) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Set up your class and board first"
        description="Your syllabus depends on your class, board and subjects."
        action={<Button href="/student/onboarding/academic">Set up my learning</Button>}
      />
    );
  }

  const subject = options.subjects.find((s) => s.subjectId === subjectId) ?? options.subjects.find((s) => s.syllabusReady) ?? options.subjects[0];
  const mastery = new Map((learning?.topics ?? []).map((t) => [t.topicId, t]));
  const stage = learning?.stage ?? null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="My syllabus" description="Everything in your syllabus, and how far you've got with each topic." />
      <div className="flex flex-wrap gap-2" role="tablist">
        {options.subjects.map((s) => (
          <button
            key={s.subjectId}
            role="tab"
            aria-selected={s.subjectId === subject?.subjectId}
            onClick={() => setSubjectId(s.subjectId)}
            className={cn(
              "min-h-11 rounded-xl border px-4 text-sm font-medium",
              s.subjectId === subject?.subjectId ? "border-ink bg-ink text-white" : "border-border bg-white text-ink hover:border-ink/40",
            )}
          >
            {s.subjectName}
          </button>
        ))}
      </div>

      {!subject?.syllabusReady ? (
        <EmptyState icon={BookOpen} title="Coming soon" description="This syllabus hasn't been published for your class yet." />
      ) : (
        <div className="flex flex-col gap-3">
          {subject.chapters.map((c) => (
            <section key={c.id} className="rounded-2xl border border-border bg-white p-4">
              <h2 className="mb-2 text-base font-semibold text-ink">{c.name}</h2>
              <ul className="flex flex-col divide-y divide-border">
                {c.topics.map((t) => {
                  const m = mastery.get(t.id);
                  const key = `topic:${t.id}`;
                  return (
                    <li key={t.id} className={cn("flex flex-wrap items-center gap-3 py-2.5", t.parentTopicId && "pl-5")}>
                      <span className="flex-1 text-sm text-ink">{t.name}</span>
                      {m ? <MasteryBadge level={m.level} score={m.score} stage={stage} /> : <span className="text-xs text-muted-2">Not started</span>}
                      {t.questionCount > 0 ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={starting !== null}
                          onClick={() => start(key, { kind: "PRACTICE", subjectId: subject.subjectId, topicIds: [t.id], difficultyLevel: null })}
                        >
                          {starting === key ? "Starting…" : "Practise"}
                        </Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
