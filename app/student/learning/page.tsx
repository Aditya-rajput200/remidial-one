"use client";

import { BookOpen } from "lucide-react";
import { useStudentData } from "@/lib/data/useStudentData";
import { getSubjectBySlug, subjectPagePath } from "@/lib/content/subjects";
import { computeSubjectProgress } from "@/lib/stats/subjectProgress";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";

export default function StudentLearningPage() {
  const { data } = useStudentData();

  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="My Learning" description="The subjects you're enrolled in, and how each is going." />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-6">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Driven by real classes, not by the lead-stage "subjects of interest"
  // wish list: a subject appears here once a class for it exists.
  const progress = computeSubjectProgress(data.sessions);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="My Learning" description="The subjects you're enrolled in, and how each is going." />

      {progress.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {progress.map((entry) => {
            const subject = getSubjectBySlug(entry.subjectSlug);
            return (
              <div
                key={entry.subjectSlug}
                className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-6"
              >
                <h3 className="text-lg font-semibold text-ink">{entry.subjectName}</h3>
                {subject ? <p className="text-sm leading-relaxed text-muted">{subject.shortDescription}</p> : null}

                <dl className="grid grid-cols-3 gap-2 border-t border-border pt-4 text-center">
                  <div>
                    <dt className="text-xs text-muted">Completed</dt>
                    <dd className="text-lg font-semibold text-ink">{entry.classesCompleted}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Upcoming</dt>
                    <dd className="text-lg font-semibold text-ink">{entry.classesUpcoming}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Avg score</dt>
                    <dd className="text-lg font-semibold text-ink">
                      {entry.averageScore === null ? "—" : entry.averageScore}
                    </dd>
                  </div>
                </dl>

                {subject ? (
                  <Button href={subjectPagePath(subject.slug)} variant="ghost" size="sm" className="w-fit">
                    View subject overview
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={BookOpen}
          title="No subjects yet"
          description="Once your advisor schedules your first class, the subject will appear here with your progress."
        />
      )}
    </div>
  );
}
