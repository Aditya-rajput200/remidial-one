import { zonedParts } from "@/lib/time/platform";

/**
 * Builds the dates of a class series: the same wall-clock time, on every
 * selected weekday, for a preset period (docs/enhancement-audit-and-plan.md
 * Phase 8). Pure and zone-explicit so it can be unit-tested and reused on the
 * client to preview a series before it's created.
 *
 * "Same time every day" is a wall-clock promise, not a fixed 24-hour step: in a
 * zone with daylight saving, adding 86 400 000 ms would drift the class an hour
 * across the change. addCalendarDays() corrects for that, so 5:00 pm stays
 * 5:00 pm. (The default platform zone, Asia/Kolkata, has no DST, but the
 * timezone is configurable — see lib/time/platform.ts.)
 */

export const SCHEDULE_PERIODS = ["1D", "2D", "3D", "1W", "2W", "1M", "2M"] as const;
export type SchedulePeriod = (typeof SCHEDULE_PERIODS)[number];

export const SCHEDULE_PERIOD_LABELS: Record<SchedulePeriod, string> = {
  "1D": "1 day",
  "2D": "2 days",
  "3D": "3 days",
  "1W": "1 week",
  "2W": "2 weeks",
  "1M": "1 month",
  "2M": "2 months",
};

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

/** Hard cap on one series — two calendar months of daily classes is 62. */
export const MAX_SERIES_LENGTH = 62;

const DAY_MS = 86_400_000;

/**
 * Moves an instant forward by whole calendar days, keeping its wall-clock time
 * in `timeZone`. Works by stepping 24h and then nudging back by however many
 * minutes the zone's offset shifted in between.
 */
export function addCalendarDays(start: Date, days: number, timeZone: string): Date {
  if (days === 0) return new Date(start.getTime());
  const base = zonedParts(start, timeZone);
  const stepped = new Date(start.getTime() + days * DAY_MS);
  const landed = zonedParts(stepped, timeZone);

  let driftMinutes = base.hour * 60 + base.minute - (landed.hour * 60 + landed.minute);
  // A drift of more than half a day means we wrapped past midnight; a DST
  // shift is at most a couple of hours, so fold the long way round back.
  if (driftMinutes > 720) driftMinutes -= 1440;
  if (driftMinutes < -720) driftMinutes += 1440;

  return new Date(stepped.getTime() + driftMinutes * 60_000);
}

/** Number of calendar days a period spans from `start`, in `timeZone`. */
export function periodLengthInDays(start: Date, period: SchedulePeriod, timeZone: string): number {
  switch (period) {
    case "1D":
      return 1;
    case "2D":
      return 2;
    case "3D":
      return 3;
    case "1W":
      return 7;
    case "2W":
      return 14;
    case "1M":
    case "2M": {
      const months = period === "1M" ? 1 : 2;
      const { year, month, day } = zonedParts(start, timeZone);
      // "One month from 31 Jan" is 28/29 Feb, not 3 Mar: clamp the day to the
      // target month's length rather than letting Date.UTC overflow into the
      // month after.
      const targetMonthIndex = month - 1 + months;
      const daysInTarget = new Date(Date.UTC(year, targetMonthIndex + 1, 0)).getUTCDate();
      const startCivil = Date.UTC(year, month - 1, day);
      const endCivil = Date.UTC(year, targetMonthIndex, Math.min(day, daysInTarget));
      return Math.round((endCivil - startCivil) / DAY_MS);
    }
  }
}

export type SeriesInput = {
  /** The first class's instant — its wall-clock time is the series' time. */
  start: Date;
  period: SchedulePeriod;
  /** Weekdays to include, 0 = Sunday (JS Date#getDay). All seven = daily. */
  daysOfWeek: readonly number[];
  timeZone: string;
};

/**
 * Every class instant in the series, in order. Only days whose weekday (read
 * in `timeZone`) is selected are kept, so "daily, but not Sundays" is just the
 * daily preset with Sunday unticked.
 */
export function buildSeriesDates(input: SeriesInput): Date[] {
  const allowed = new Set(input.daysOfWeek);
  const span = periodLengthInDays(input.start, input.period, input.timeZone);
  const dates: Date[] = [];

  for (let offset = 0; offset < span; offset += 1) {
    const candidate = addCalendarDays(input.start, offset, input.timeZone);
    if (allowed.has(zonedParts(candidate, input.timeZone).dayOfWeek)) dates.push(candidate);
  }

  return dates;
}
