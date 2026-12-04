"use client";

import Link from "next/link";
import {
  BookOpenCheck,
  Calendar as CalendarIcon,
  ClipboardEdit,
  Clock3,
  FileText,
  History,
  Lock,
  Sparkles,
  Star,
  Video,
} from "lucide-react";
import type { DashboardSession } from "@/lib/data/types";
import { useNow } from "@/lib/client/useNow";
import { formatCountdown, joinState, joinWindow } from "@/lib/classes/joinWindow";
import { formatClassTime } from "@/lib/time/platform";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

type Viewer = "student" | "mentor";

const DEFAULT_ZONE = "Asia/Kolkata";

function statusLabel(session: DashboardSession): { label: string; tone: "lime" | "outline" | "ink" } {
  if (session.bookingStatus === "NO_SHOW") return { label: "missed", tone: "ink" };
  if (session.status === "upcoming") return { label: "upcoming", tone: "lime" };
  if (session.status === "completed") return { label: "completed", tone: "outline" };
  return { label: "cancelled", tone: "outline" };
}

function timeOnly(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

function formatActualTiming(startedAt: string, endedAt: string | null, timeZone: string) {
  if (!endedAt) return `Started ${timeOnly(startedAt, timeZone)} · in progress`;
  const minutes = Math.max(1, Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60000));
  return `${minutes} min actual · ${timeOnly(startedAt, timeZone)}–${timeOnly(endedAt, timeZone)}`;
}

/**
 * One class. Read-only apart from the Join button and the report link:
 * scheduling changes are the counsellor's (docs/enhancement-audit-and-plan.md
 * §5.4), and a teacher completes a class by filing its report.
 */
export function SessionCard({
  session,
  viewer,
  timezone = DEFAULT_ZONE,
  compact = false,
}: {
  session: DashboardSession;
  viewer: Viewer;
  /** The platform timezone, from the bookings API — times are shown on that clock. */
  timezone?: string;
  /** Tighter layout for lists like the overview. */
  compact?: boolean;
}) {
  const status = statusLabel(session);
  const isUpcoming = session.status === "upcoming";
  // Time-dependent, so read from the ticking clock rather than Date.now() in
  // render: the "File class report" button appears on its own when class starts.
  const now = useNow(30_000);
  const hasStarted = now ? new Date(session.date).getTime() <= now.getTime() : false;

  return (
    <div className={cn("flex flex-col gap-3 rounded-2xl border border-border bg-white", compact ? "p-4" : "p-5 sm:p-6")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={cn("font-semibold text-ink", compact ? "text-base" : "text-base sm:text-lg")}>
              {session.subjectName}
            </h3>
            <Badge tone={status.tone} className={cn(status.label === "cancelled" && "text-error")}>
              {status.label}
            </Badge>
            {typeof session.mentorRating === "number" ? (
              <Badge tone="lime" className="normal-case">
                <Star className="h-3 w-3 fill-current" aria-hidden />
                {session.mentorRating}/10
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted">
            with <span className="font-medium text-ink">{session.counterpartName}</span>
            {session.classBandName ? ` · ${session.classBandName}` : ""}
          </p>
        </div>
      </div>

      <p className="flex items-start gap-1.5 text-sm">
        <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
        {session.plannedTopic ? (
          <span className="text-ink">{session.plannedTopic}</span>
        ) : (
          <span className="text-muted-2">{isUpcoming ? "Topic to be announced" : "No topic recorded"}</span>
        )}
      </p>

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted">
        <span className="inline-flex items-center gap-1.5">
          <CalendarIcon className="h-4 w-4" aria-hidden />
          {formatClassTime(new Date(session.date), timezone)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock3 className="h-4 w-4" aria-hidden />
          {session.durationMinutes} min
        </span>
        {session.actualStartedAt ? (
          <span className="inline-flex items-center gap-1.5">
            <History className="h-4 w-4" aria-hidden />
            {formatActualTiming(session.actualStartedAt, session.actualEndedAt ?? null, timezone)}
          </span>
        ) : null}
      </div>

      {!compact && session.notes ? <p className="text-sm leading-relaxed text-muted">{session.notes}</p> : null}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {isUpcoming ? <JoinButton session={session} timezone={timezone} /> : null}

        {viewer === "mentor" && session.status !== "cancelled" && (hasStarted || !isUpcoming) ? (
          <Button
            href={`/mentor/classes/${session.id}/report`}
            size="sm"
            variant={session.hasReport ? "secondary-outline" : "primary-black"}
            className="gap-1.5"
          >
            <ClipboardEdit className="h-4 w-4" aria-hidden />
            {session.hasReport ? "Edit class report" : "File class report"}
          </Button>
        ) : null}

        {viewer === "mentor" && session.status !== "cancelled" && (hasStarted || !isUpcoming) ? (
          <Button
            href={`/mentor/classes/${session.id}/report#class-notes`}
            size="sm"
            variant="secondary-outline"
            className="gap-1.5"
          >
            <Sparkles className="h-4 w-4" aria-hidden />
            Share notes PDF
          </Button>
        ) : null}

        {viewer === "student" && session.hasReport ? (
          <Button href={`/student/classes/${session.id}`} size="sm" variant="secondary-outline" className="gap-1.5">
            <FileText className="h-4 w-4" aria-hidden />
            Class report{session.homeworkCount > 0 ? ` · ${session.homeworkCount} homework` : ""}
          </Button>
        ) : null}

        {viewer === "student" && !isUpcoming && !session.hasReport && session.status === "completed" ? (
          <span className="text-xs text-muted-2">Your teacher hasn&apos;t filed the report yet.</span>
        ) : null}

        {session.status === "cancelled" ? (
          <p className="text-sm text-muted">This class was cancelled. Your counsellor can arrange a replacement.</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Locked until 15 minutes before the class, with a live countdown; open for
 * the class and 30 minutes after; then "Room closed". The server enforces the
 * same window (app/api/bookings/[id]/video-token) — this is the courtesy, so
 * nobody has to click to find out.
 */
function JoinButton({ session, timezone }: { session: DashboardSession; timezone: string }) {
  const now = useNow(15_000);

  if (!now) {
    return (
      <Button size="sm" variant="secondary-outline" className="gap-1.5" disabled>
        <Lock className="h-4 w-4" aria-hidden />
        Join
      </Button>
    );
  }

  const state = joinState(session.date, session.durationMinutes, now);
  const { opensAt } = joinWindow(session.date, session.durationMinutes);

  if (state === "open") {
    return (
      <Link
        href={`/session/${session.id}/room`}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-lime px-4 text-sm font-semibold text-ink transition hover:brightness-95"
      >
        <Video className="h-4 w-4" aria-hidden />
        Join class
      </Link>
    );
  }

  if (state === "locked") {
    return (
      <span
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-medium text-muted"
        aria-disabled="true"
        title={`The room opens at ${timeOnly(opensAt.toISOString(), timezone)}, 15 minutes before the class.`}
      >
        <Lock className="h-4 w-4" aria-hidden />
        Opens {formatCountdown(opensAt, now)}
      </span>
    );
  }

  return (
    <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-medium text-muted-2">
      <Lock className="h-4 w-4" aria-hidden />
      Room closed
    </span>
  );
}
