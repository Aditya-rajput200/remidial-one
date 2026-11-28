"use client";

import { CalendarClock, Users, CheckCircle2, MessageSquare, ClipboardEdit } from "lucide-react";
import { useSession } from "@/lib/auth/SessionProvider";
import { useApi } from "@/lib/client/apiCache";
import { useMentorData } from "@/lib/data/useMentorData";
import type { ThreadSummaryDto } from "@/lib/messages/dto";
import { formatClassTime } from "@/lib/time/platform";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatCard } from "@/components/dashboard/StatCard";
import { OverviewClasses } from "@/components/dashboard/OverviewClasses";
import { Button } from "@/components/ui/Button";
import { SkeletonStatCards, SkeletonSessionList } from "@/components/dashboard/DashboardSkeletons";

type ReportDue = {
  id: string;
  scheduledAt: string;
  plannedTopic: string | null;
  subjectName: string;
  studentName: string;
};

export default function MentorDashboardPage() {
  const { session } = useSession();
  const { data } = useMentorData();
  const { data: inbox } = useApi<{ threads: ThreadSummaryDto[] }>("/api/messages");
  // Classes that have started without a report — the report is what
  // completes a class and feeds the student's progress report.
  const { data: due } = useApi<{ classes: ReportDue[] }>("/api/mentor/reports-due");

  if (!data) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader title={`Welcome back, ${session?.name.split(" ")[0] ?? ""}`} description="Here's what's happening with your students today." />
        <SkeletonStatCards count={4} />
        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-ink">Today&apos;s classes</h2>
          <SkeletonSessionList count={2} />
        </div>
      </div>
    );
  }

  const upcoming = data.sessions.filter((s) => s.status === "upcoming");
  const completed = data.sessions.filter((s) => s.status === "completed");
  const uniqueStudents = new Set(data.sessions.map((s) => s.counterpartId)).size;
  const unread = inbox?.threads.reduce((sum, thread) => sum + thread.unreadCount, 0) ?? 0;
  const reportsDue = due?.classes ?? [];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`Welcome back, ${session?.name.split(" ")[0]}`}
        description="Here's what's happening with your students today."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={CalendarClock} value={upcoming.length} label="Upcoming classes" />
        <StatCard icon={Users} value={uniqueStudents} label="Assigned students" />
        <StatCard
          icon={CheckCircle2}
          value={completed.length}
          label="Classes completed"
          hint={reportsDue.length > 0 ? `${reportsDue.length} report${reportsDue.length === 1 ? "" : "s"} to file` : undefined}
        />
        <StatCard icon={MessageSquare} value={unread} label="Unread messages" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <OverviewClasses
            sessions={data.sessions}
            viewer="mentor"
            timezone={data.timezone}
            emptyAction={
              <Button href="/mentor/settings" variant="primary-black">
                Set your availability
              </Button>
            }
          />
          <Button href="/mentor/timetable" variant="ghost" size="sm" className="w-fit">
            See the full timetable and plan topics
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-ink">Class reports to file</h2>
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
            {reportsDue.length === 0 ? (
              <p className="text-sm text-muted">You&apos;re up to date — every class you&apos;ve taught has a report.</p>
            ) : (
              <>
                <p className="text-xs text-muted">
                  A class counts as completed once you file its report, and the student&apos;s progress report is built
                  from these.
                </p>
                <ul className="flex flex-col divide-y divide-border">
                  {reportsDue.slice(0, 6).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {item.studentName} · {item.subjectName}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {formatClassTime(new Date(item.scheduledAt), data.timezone)}
                          {item.plannedTopic ? ` · ${item.plannedTopic}` : ""}
                        </p>
                      </div>
                      <Button href={`/mentor/classes/${item.id}/report`} size="sm" variant="primary-black" className="shrink-0 gap-1.5">
                        <ClipboardEdit className="h-4 w-4" aria-hidden />
                        File
                      </Button>
                    </li>
                  ))}
                </ul>
                {reportsDue.length > 6 ? (
                  <p className="text-xs text-muted">+{reportsDue.length - 6} more on the Classes page.</p>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
