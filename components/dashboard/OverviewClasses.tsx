"use client";

import { CalendarClock } from "lucide-react";
import type { DashboardSession } from "@/lib/data/types";
import { useNow } from "@/lib/client/useNow";
import { selectOverviewDay } from "@/lib/classes/overviewDay";
import { SessionCard } from "@/components/dashboard/SessionCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";

/**
 * The Overview's class list: today's classes until 10 pm, then the next day
 * that has classes — see lib/classes/overviewDay.ts for the exact rule. Ticks
 * every 30 seconds, so it rolls over on its own without a reload when the
 * last class ends or 10 pm passes.
 */
export function OverviewClasses({
  sessions,
  viewer,
  timezone,
  emptyAction,
}: {
  sessions: DashboardSession[];
  viewer: "student" | "mentor";
  timezone: string;
  emptyAction?: React.ReactNode;
}) {
  const now = useNow(30_000);

  if (!now) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  const day = selectOverviewDay(sessions, now, timezone);

  if (day.kind === "none") {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-ink">Classes</h2>
        <EmptyState
          icon={CalendarClock}
          title="No upcoming classes"
          description={
            viewer === "student"
              ? "Your counsellor schedules your classes. Your timetable will appear here as soon as it's set."
              : "Classes appear here once a counsellor schedules them with your assigned students."
          }
          action={emptyAction}
        />
      </div>
    );
  }

  const heading =
    day.kind === "today"
      ? `Today's classes`
      : day.isTomorrow
        ? "Tomorrow's classes"
        : `Next classes · ${day.label}`;

  const subheading =
    day.kind === "today"
      ? `${day.classes.length} class${day.classes.length === 1 ? "" : "es"} today`
      : day.isTomorrow
        ? "Today's classes are done."
        : "No classes tomorrow — this is the next day you have one.";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">{heading}</h2>
        <p className="text-xs text-muted">{subheading}</p>
      </div>
      <div className="flex flex-col gap-3">
        {day.classes.map((session) => (
          <SessionCard key={session.id} session={session} viewer={viewer} timezone={timezone} compact />
        ))}
      </div>
    </div>
  );
}
