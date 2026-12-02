"use client";

import Link from "next/link";
import { CalendarClock, BookOpen, Star, MessageSquare } from "lucide-react";
import { useSession } from "@/lib/auth/SessionProvider";
import { useApi } from "@/lib/client/apiCache";
import { useStudentData } from "@/lib/data/useStudentData";
import { computeSubjectProgress } from "@/lib/stats/subjectProgress";
import type { ThreadSummaryDto } from "@/lib/messages/dto";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatCard } from "@/components/dashboard/StatCard";
import { OverviewClasses } from "@/components/dashboard/OverviewClasses";
import { Button } from "@/components/ui/Button";
import { SkeletonStatCards, SkeletonSessionList } from "@/components/dashboard/DashboardSkeletons";
import { Skeleton } from "@/components/ui/Skeleton";
import { AcademicSetupPrompt } from "@/components/curriculum/AcademicSetupPrompt";
import { TodayCard } from "@/components/learning/TodayCard";

export default function StudentDashboardPage() {
  const { session } = useSession();
  const { data } = useStudentData();
  // Unread count is a real number from the messaging API, not a tally of
  // locally seeded demo messages.
  const { data: inbox } = useApi<{ threads: ThreadSummaryDto[] }>("/api/messages");

  if (!data) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader title={`Welcome back, ${session?.name.split(" ")[0] ?? ""}`} description="Here's where your learning stands today." />
        <SkeletonStatCards count={4} />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-4 lg:col-span-2">
            <h2 className="text-lg font-semibold text-ink">Today&apos;s classes</h2>
            <SkeletonSessionList count={1} />
          </div>
          <div className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold text-ink">Subject progress</h2>
            <Skeleton className="h-40 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  const upcoming = data.sessions.filter((s) => s.status === "upcoming").sort((a, b) => a.date.localeCompare(b.date));
  const completed = data.sessions.filter((s) => s.status === "completed");
  const progress = computeSubjectProgress(data.sessions);

  const scored = completed.filter((s) => typeof s.mentorRating === "number");
  const averageScore =
    scored.length > 0
      ? Math.round((scored.reduce((sum, s) => sum + (s.mentorRating ?? 0), 0) / scored.length) * 10) / 10
      : null;
  const unread = inbox?.threads.reduce((sum, thread) => sum + thread.unreadCount, 0) ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`Welcome back, ${session?.name.split(" ")[0]}`}
        description="Here's where your learning stands today."
      />

      <AcademicSetupPrompt />
      <TodayCard />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={CalendarClock} value={upcoming.length} label="Upcoming classes" />
        <StatCard icon={BookOpen} value={completed.length} label="Classes completed" />
        <StatCard
          icon={Star}
          value={averageScore === null ? "—" : `${averageScore}/10`}
          label="Average score"
          hint={scored.length > 0 ? `From ${scored.length} scored ${scored.length === 1 ? "class" : "classes"}` : "No scores yet"}
        />
        <StatCard icon={MessageSquare} value={unread} label="Unread messages" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {/* Today's classes until 10 pm, then the next day that has one —
              see lib/classes/overviewDay.ts. */}
          <OverviewClasses
            sessions={data.sessions}
            viewer="student"
            timezone={data.timezone}
            emptyAction={
              <Button href="/student/messages" variant="primary-black">
                Message your teacher
              </Button>
            }
          />
          <Button href="/student/timetable" variant="ghost" size="sm" className="w-fit">
            See the full timetable
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-ink">Subject progress</h2>
          <div className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
            {progress.length > 0 ? (
              <>
                {progress.map((entry) => (
                  <div key={entry.subjectSlug} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-ink">{entry.subjectName}</span>
                    <span className="shrink-0 text-xs text-muted">
                      {entry.classesCompleted} done
                      {entry.classesUpcoming > 0 ? ` · ${entry.classesUpcoming} upcoming` : ""}
                      {entry.averageScore !== null ? ` · ${entry.averageScore}/10` : ""}
                    </span>
                  </div>
                ))}
                <Link
                  href="/student/progress"
                  className="mt-1 text-xs font-semibold text-ink underline underline-offset-4"
                >
                  View full progress
                </Link>
              </>
            ) : (
              <p className="text-sm text-muted">
                Your subjects will show up here once your first class is scheduled.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
