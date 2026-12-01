/**
 * The platform's business clock.
 *
 * MentorAvailability stores dayOfWeek + startHour/endHour as plain integers
 * with no timezone attached, and Booking.scheduledAt is a UTC instant. To
 * compare the two, availability has to be read in *some* zone — so the
 * product picks one: a single business timezone, overridable per deployment
 * via PLATFORM_TIMEZONE. A tuition business runs on one clock, and pinning it
 * here keeps "Tuesday 5pm" meaning the same thing in the scheduler, the
 * calendar and the reminder emails.
 *
 * This is NOT the same thing as a user's own `User.timezone`, which exists for
 * per-user display. Where a value is shown to one specific person, prefer
 * their zone and fall back to this.
 *
 * Client components must pass a timezone explicitly rather than relying on the
 * default: PLATFORM_TIMEZONE is a non-NEXT_PUBLIC env var, so in the browser it
 * always reads as the hardcoded fallback. The calendar API returns the real
 * value in its `timezone` field for exactly this reason.
 */
export const PLATFORM_TIMEZONE = process.env.PLATFORM_TIMEZONE || "Asia/Kolkata";

const DAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export type ZonedParts = {
  /** 0 = Sunday, matching JS Date#getDay and MentorAvailability.dayOfWeek. */
  dayOfWeek: number;
  hour: number;
  minute: number;
  year: number;
  month: number;
  day: number;
};

/** Breaks a UTC instant into wall-clock parts in `timeZone`. */
export function zonedParts(date: Date, timeZone: string = PLATFORM_TIMEZONE): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    // h23 avoids the "24" that hour12:false emits for midnight in some engines.
    hourCycle: "h23",
  }).formatToParts(date);

  const lookup = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";

  return {
    dayOfWeek: DAY_INDEX[lookup("weekday")] ?? 0,
    hour: Number(lookup("hour")),
    minute: Number(lookup("minute")),
    year: Number(lookup("year")),
    month: Number(lookup("month")),
    day: Number(lookup("day")),
  };
}

/**
 * The instant at which the wall clock in `timeZone` reads the given date and
 * minutes-past-midnight. Inverse of zonedParts; corrects for the zone's
 * offset on that day (so DST zones are handled), used by the teacher matcher
 * to turn "Mondays 5 PM" into concrete instants.
 */
export function zonedInstant(
  year: number,
  month: number,
  day: number,
  minutesOfDay: number,
  timeZone: string = PLATFORM_TIMEZONE,
): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, Math.floor(minutesOfDay / 60), minutesOfDay % 60);
  let guess = new Date(wallAsUtc);
  // Two passes converge for every real zone (the second fixes DST edges).
  for (let i = 0; i < 2; i += 1) {
    const p = zonedParts(guess, timeZone);
    const seenAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    guess = new Date(guess.getTime() + (wallAsUtc - seenAsUtc));
  }
  return guess;
}

/** "Tue, 2 Dec, 5:00 pm" in the given zone — the format used in class emails. */
export function formatClassTime(date: Date, timeZone: string = PLATFORM_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** Short zone label for emails, so "5:00 pm" is never ambiguous. */
export function timeZoneLabel(timeZone: string = PLATFORM_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(new Date());
  return parts.find((part) => part.type === "timeZoneName")?.value ?? timeZone;
}
