/**
 * Business date ranges, all on the Asia/Kolkata clock (PLATFORM_TIMEZONE).
 * Pure: every function takes `now` so tests can pin it.
 *
 * A range is half-open: [from, to). `fromKey`/`toKey` are the inclusive IST
 * calendar dates for display ("1 Dec – 31 Dec").
 * The financial year runs April → March (Indian FY).
 */
import { PLATFORM_TIMEZONE, zonedInstant, zonedParts } from "@/lib/time/platform";

export const RANGE_PRESETS = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "last_7", label: "Last 7 days" },
  { key: "last_30", label: "Last 30 days" },
  { key: "this_month", label: "This month" },
  { key: "prev_month", label: "Previous month" },
  { key: "this_quarter", label: "This quarter" },
  { key: "prev_quarter", label: "Previous quarter" },
  { key: "this_fy", label: "This financial year" },
  { key: "prev_fy", label: "Previous financial year" },
  { key: "custom", label: "Custom range" },
] as const;

export type RangePreset = (typeof RANGE_PRESETS)[number]["key"];

export type YMD = { y: number; m: number; d: number };

export type DateRange = {
  preset: RangePreset;
  label: string;
  from: Date;
  to: Date;
  fromKey: string;
  /** Inclusive last day. */
  toKey: string;
  days: number;
};

const DAY_MS = 86_400_000;

export function ymdKey({ y, m, d }: YMD): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseYmd(key: string): YMD | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return null;
  return { y, m, d };
}

/** Calendar arithmetic on IST dates, done in UTC space (no DST in IST). */
export function addDays(date: YMD, days: number): YMD {
  const t = new Date(Date.UTC(date.y, date.m - 1, date.d) + days * DAY_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function addMonths(date: YMD, months: number): YMD {
  const index = date.y * 12 + (date.m - 1) + months;
  return { y: Math.floor(index / 12), m: (index % 12) + 1, d: 1 };
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function todayIst(now: Date = new Date(), timeZone = PLATFORM_TIMEZONE): YMD {
  const p = zonedParts(now, timeZone);
  return { y: p.year, m: p.month, d: p.day };
}

/** Start-of-day instant of an IST calendar date. */
export function startOf(date: YMD, timeZone = PLATFORM_TIMEZONE): Date {
  return zonedInstant(date.y, date.m, date.d, 0, timeZone);
}

/** "YYYY-MM" of an instant on the business clock. */
export function monthKeyOf(instant: Date, timeZone = PLATFORM_TIMEZONE): string {
  const p = zonedParts(instant, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}`;
}

/** "YYYY-MM-DD" of an instant on the business clock. */
export function dayKeyOf(instant: Date, timeZone = PLATFORM_TIMEZONE): string {
  const p = zonedParts(instant, timeZone);
  return ymdKey({ y: p.year, m: p.month, d: p.day });
}

export function isMonthKey(key: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(key);
}

export function parseMonthKey(key: string): { y: number; m: number } {
  if (!isMonthKey(key)) throw new RangeError(`Not a month key: ${key}`);
  return { y: Number(key.slice(0, 4)), m: Number(key.slice(5, 7)) };
}

export function shiftMonthKey(key: string, months: number): string {
  const { y, m } = parseMonthKey(key);
  const next = addMonths({ y, m, d: 1 }, months);
  return `${next.y}-${String(next.m).padStart(2, "0")}`;
}

export function monthLabel(key: string): string {
  const { y, m } = parseMonthKey(key);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
}

/** The [from, to) instants of a "YYYY-MM" business month. */
export function monthRange(key: string): DateRange {
  const { y, m } = parseMonthKey(key);
  const first = { y, m, d: 1 };
  const next = addMonths(first, 1);
  return build("custom", monthLabel(key), first, next);
}

/** The last `n` month keys ending with the month containing `now` (oldest first). */
export function lastMonthKeys(n: number, now: Date = new Date()): string[] {
  const current = monthKeyOf(now);
  return Array.from({ length: n }, (_, i) => shiftMonthKey(current, i - (n - 1)));
}

function build(preset: RangePreset, label: string, first: YMD, endExclusive: YMD): DateRange {
  const from = startOf(first);
  const to = startOf(endExclusive);
  const last = addDays(endExclusive, -1);
  return {
    preset,
    label,
    from,
    to,
    fromKey: ymdKey(first),
    toKey: ymdKey(last),
    days: Math.round((Date.UTC(endExclusive.y, endExclusive.m - 1, endExclusive.d) - Date.UTC(first.y, first.m - 1, first.d)) / DAY_MS),
  };
}

function quarterStart(date: YMD): YMD {
  // Calendar quarters (Jan–Mar, Apr–Jun, …), which line up with the Apr–Mar FY.
  return { y: date.y, m: Math.floor((date.m - 1) / 3) * 3 + 1, d: 1 };
}

function fyStart(date: YMD): YMD {
  return { y: date.m >= 4 ? date.y : date.y - 1, m: 4, d: 1 };
}

function fyLabel(start: YMD): string {
  return `FY ${start.y}–${String((start.y + 1) % 100).padStart(2, "0")}`;
}

/**
 * Resolves a preset (or a custom from/to) into a range. Custom dates are
 * inclusive on both ends; an inverted or > 3-year custom range is rejected.
 */
export function resolveRange(
  preset: string | null | undefined,
  custom: { from?: string | null; to?: string | null } = {},
  now: Date = new Date(),
): DateRange {
  const today = todayIst(now);
  const key = (RANGE_PRESETS.some((p) => p.key === preset) ? preset : "this_month") as RangePreset;
  const label = RANGE_PRESETS.find((p) => p.key === key)!.label;
  switch (key) {
    case "today":
      return build(key, label, today, addDays(today, 1));
    case "yesterday":
      return build(key, label, addDays(today, -1), today);
    case "last_7":
      return build(key, label, addDays(today, -6), addDays(today, 1));
    case "last_30":
      return build(key, label, addDays(today, -29), addDays(today, 1));
    case "this_month": {
      const first = { ...today, d: 1 };
      return build(key, monthLabel(ymdKey(first).slice(0, 7)), first, addMonths(first, 1));
    }
    case "prev_month": {
      const first = addMonths({ ...today, d: 1 }, -1);
      return build(key, monthLabel(ymdKey(first).slice(0, 7)), first, addMonths(first, 1));
    }
    case "this_quarter": {
      const first = quarterStart(today);
      return build(key, label, first, addMonths(first, 3));
    }
    case "prev_quarter": {
      const first = addMonths(quarterStart(today), -3);
      return build(key, label, first, addMonths(first, 3));
    }
    case "this_fy": {
      const first = fyStart(today);
      return build(key, fyLabel(first), first, addMonths(first, 12));
    }
    case "prev_fy": {
      const first = addMonths(fyStart(today), -12);
      return build(key, fyLabel(first), first, addMonths(first, 12));
    }
    case "custom": {
      const from = custom.from ? parseYmd(custom.from) : null;
      const to = custom.to ? parseYmd(custom.to) : null;
      if (!from || !to) throw new RangeError("Custom range needs valid from and to dates (YYYY-MM-DD).");
      const end = addDays(to, 1);
      const span = (Date.UTC(end.y, end.m - 1, end.d) - Date.UTC(from.y, from.m - 1, from.d)) / DAY_MS;
      if (span <= 0) throw new RangeError("The custom range ends before it starts.");
      if (span > 366 * 3) throw new RangeError("Custom ranges are limited to three years.");
      return build("custom", `${ymdKey(from)} → ${ymdKey(to)}`, from, end);
    }
  }
}

/**
 * The comparison period: the previous calendar month / quarter / FY for those
 * presets, otherwise the same number of days immediately before.
 */
export function previousRange(range: DateRange): DateRange {
  const first = parseYmd(range.fromKey)!;
  const monthsByPreset: Partial<Record<RangePreset, number>> = {
    this_month: 1,
    prev_month: 1,
    this_quarter: 3,
    prev_quarter: 3,
    this_fy: 12,
    prev_fy: 12,
  };
  const months = monthsByPreset[range.preset];
  if (months) {
    const start = addMonths(first, -months);
    return build("custom", "Previous period", start, first);
  }
  return build("custom", "Previous period", addDays(first, -range.days), first);
}

export function inRange(instant: Date | null | undefined, range: Pick<DateRange, "from" | "to">): boolean {
  if (!instant) return false;
  const t = instant.getTime();
  return t >= range.from.getTime() && t < range.to.getTime();
}

/** Every "YYYY-MM" that a range touches, oldest first. */
export function monthKeysInRange(range: Pick<DateRange, "from" | "to">): string[] {
  const keys: string[] = [];
  let key = monthKeyOf(range.from);
  const last = monthKeyOf(new Date(range.to.getTime() - 1));
  while (key <= last && keys.length < 60) {
    keys.push(key);
    key = shiftMonthKey(key, 1);
  }
  return keys;
}

/** Every "YYYY-MM-DD" in a range (capped at 400 days). */
export function dayKeysInRange(range: Pick<DateRange, "fromKey" | "toKey">): string[] {
  const keys: string[] = [];
  let day = parseYmd(range.fromKey)!;
  const last = range.toKey;
  while (ymdKey(day) <= last && keys.length < 400) {
    keys.push(ymdKey(day));
    day = addDays(day, 1);
  }
  return keys;
}

/** A Postgres DATE column holds midnight UTC of the calendar date. */
export function dateColumnToKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" → the Date Prisma writes to a @db.Date column. */
export function keyToDateColumn(key: string): Date {
  const ymd = parseYmd(key);
  if (!ymd) throw new RangeError(`Not a date: ${key}`);
  return new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d));
}
