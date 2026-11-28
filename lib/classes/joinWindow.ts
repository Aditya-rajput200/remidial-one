/**
 * When a class's room is open. Shared by the server (which refuses to mint a
 * video or whiteboard token outside the window — the real gate) and the
 * dashboards (which lock the Join button with a countdown — the courtesy), so
 * the two can never disagree about the time.
 *
 * Pure and client-safe: no server-only imports.
 */

/** The room opens this many minutes before the scheduled start. */
export const JOIN_OPENS_MINUTES_BEFORE = 15;
/** …and stays open this long past the scheduled end, so an overrunning class isn't cut off. */
export const JOIN_CLOSES_MINUTES_AFTER = 30;

export type JoinState = "locked" | "open" | "closed";

export function joinWindow(scheduledAt: Date | string, durationMinutes: number) {
  const start = new Date(scheduledAt).getTime();
  return {
    opensAt: new Date(start - JOIN_OPENS_MINUTES_BEFORE * 60_000),
    closesAt: new Date(start + (durationMinutes + JOIN_CLOSES_MINUTES_AFTER) * 60_000),
  };
}

export function joinState(scheduledAt: Date | string, durationMinutes: number, now: Date = new Date()): JoinState {
  const { opensAt, closesAt } = joinWindow(scheduledAt, durationMinutes);
  if (now < opensAt) return "locked";
  if (now > closesAt) return "closed";
  return "open";
}

/** "in 2 h 5 min" / "in 4 min" / "in under a minute" — for the locked button. */
export function formatCountdown(target: Date, now: Date = new Date()): string {
  const totalSeconds = Math.max(0, Math.round((target.getTime() - now.getTime()) / 1000));
  if (totalSeconds < 60) return "in under a minute";
  const totalMinutes = Math.ceil(totalSeconds / 60);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `in ${days} d ${hours} h`;
  if (hours > 0) return minutes > 0 ? `in ${hours} h ${minutes} min` : `in ${hours} h`;
  return `in ${minutes} min`;
}
