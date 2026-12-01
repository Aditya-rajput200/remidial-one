// Date-range helpers for visitor analytics. Pure; shared by server queries and admin UI.

export const ANALYTICS_TZ = "Asia/Kolkata";
export const RANGE_OPTIONS = [7, 30, 90] as const;
export type RangeDays = (typeof RANGE_OPTIONS)[number];

export function parseRange(value: string | null): RangeDays {
  const n = Number(value);
  return (RANGE_OPTIONS as readonly number[]).includes(n) ? (n as RangeDays) : 30;
}

/** YYYY-MM-DD of `date` in IST. */
export function istDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ANALYTICS_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** UTC instant of IST midnight `daysAgo` days before today (0 = today). */
export function istStartOfDay(now: Date, daysAgo: number): Date {
  const key = istDateKey(new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000));
  // IST is a fixed UTC+05:30 offset (no DST).
  return new Date(`${key}T00:00:00+05:30`);
}

/** Every IST date key from `days - 1` days ago through today, oldest first. */
export function dateKeys(now: Date, days: number): string[] {
  return Array.from({ length: days }, (_, i) => istDateKey(new Date(now.getTime() - (days - 1 - i) * 24 * 60 * 60 * 1000)));
}
