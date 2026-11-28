import { joinState } from "@/lib/classes/joinWindow";
import { zonedParts } from "@/lib/time/platform";

/**
 * Which day's classes the student/teacher Overview shows.
 *
 *  - Until 10 pm (platform time), show **today** — as long as today still has
 *    a class that isn't over.
 *  - Once today's classes are all over, or it's past 10 pm, move on to the
 *    **next day that has a class**: "Tomorrow" when that's tomorrow, otherwise
 *    the weekday and date ("Thursday, 4 Dec"), so an empty tomorrow never
 *    reads as "no classes".
 *  - One exception to the 10 pm cut-off: a class that's live or inside its
 *    join window keeps today on screen, so a 10:30 pm class is never hidden
 *    while it's actually happening.
 *
 * Pure and zone-explicit — client components pass the platform timezone they
 * got from the API (lib/time/platform.ts explains why it can't be read here).
 */

export const OVERVIEW_CUTOFF_HOUR = 22;

type OverviewSession = { date: string; durationMinutes: number; status: string };

export type OverviewDay<T> =
  | { kind: "today"; label: string; classes: T[] }
  | { kind: "next"; label: string; isTomorrow: boolean; classes: T[] }
  | { kind: "none" };

function dayKey(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function isOver(session: OverviewSession, now: Date) {
  if (session.status === "completed") return true;
  return new Date(session.date).getTime() + session.durationMinutes * 60_000 <= now.getTime();
}

export function selectOverviewDay<T extends OverviewSession>(
  sessions: T[],
  now: Date,
  timeZone: string,
  cutoffHour: number = OVERVIEW_CUTOFF_HOUR,
): OverviewDay<T> {
  const active = sessions
    .filter((session) => session.status !== "cancelled")
    .sort((a, b) => a.date.localeCompare(b.date));

  const todayKey = dayKey(now, timeZone);
  const today = active.filter((session) => dayKey(new Date(session.date), timeZone) === todayKey);
  const stillToCome = today.filter((session) => !isOver(session, now));

  const beforeCutoff = zonedParts(now, timeZone).hour < cutoffHour;
  const somethingLive = stillToCome.some(
    (session) => joinState(session.date, session.durationMinutes, now) === "open",
  );

  if (stillToCome.length > 0 && (beforeCutoff || somethingLive)) {
    // All of today's classes, finished ones included, so the day reads whole.
    return { kind: "today", label: "Today", classes: today };
  }

  const later = active.filter(
    (session) =>
      session.status === "upcoming" &&
      new Date(session.date).getTime() > now.getTime() &&
      dayKey(new Date(session.date), timeZone) > todayKey,
  );
  if (later.length === 0) return { kind: "none" };

  const nextKey = dayKey(new Date(later[0].date), timeZone);
  const classes = later.filter((session) => dayKey(new Date(session.date), timeZone) === nextKey);

  const tomorrowKey = dayKey(new Date(now.getTime() + 86_400_000), timeZone);
  const isTomorrow = nextKey === tomorrowKey;
  const label = isTomorrow
    ? "Tomorrow"
    : new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "long", day: "numeric", month: "short" }).format(
        new Date(classes[0].date),
      );

  return { kind: "next", label, isTomorrow, classes };
}
