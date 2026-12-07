/**
 * Scheduling + retry policy for the email queue. Pure.
 */
import { zonedInstant } from "@/lib/time/platform";

export class ScheduleError extends Error {}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * "2026-12-10" + "17:30" in `timeZone` → UTC instant. Throws ScheduleError
 * for malformed input, unknown zones, or a time not at least `minLeadMs` in
 * the future.
 */
export function resolveScheduledAt(
  date: string,
  time: string,
  timeZone: string,
  now: Date = new Date(),
  minLeadMs = 60_000,
): Date {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? "");
  const t = /^(\d{1,2}):(\d{2})$/.exec(time ?? "");
  if (!d || !t) throw new ScheduleError("Pick a date and a time.");
  if (!isValidTimeZone(timeZone)) throw new ScheduleError(`Unknown time zone "${timeZone}".`);
  const [y, mo, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [h, mi] = [Number(t[1]), Number(t[2])];
  if (mo < 1 || mo > 12 || day < 1 || day > 31 || h > 23 || mi > 59) throw new ScheduleError("That date or time doesn't exist.");
  // Reject Feb 30 etc.: round-trip through UTC.
  const probe = new Date(Date.UTC(y, mo - 1, day));
  if (probe.getUTCMonth() !== mo - 1) throw new ScheduleError("That date doesn't exist.");
  const at = zonedInstant(y, mo, day, h * 60 + mi, timeZone);
  if (at.getTime() < now.getTime() + minLeadMs) throw new ScheduleError("The scheduled time must be in the future.");
  return at;
}

/** Retry policy: attempt n (1-based) failed transiently → wait before n+1. */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000];
export const DEFAULT_MAX_ATTEMPTS = 4;

export function nextRetryAt(attempts: number, now: Date = new Date(), maxAttempts = DEFAULT_MAX_ATTEMPTS): Date | null {
  if (attempts >= maxAttempts) return null;
  const delay = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)] ?? RETRY_DELAYS_MS[0];
  return new Date(now.getTime() + delay);
}

/**
 * Transient = worth retrying (rate limit, provider 5xx, network). Anything
 * else (validation, unverified domain, bad address) fails permanently.
 */
export function isTransientError(error: { statusCode?: number | null; name?: string | null; message?: string | null }): boolean {
  const code = error.statusCode ?? null;
  if (code === 429) return true;
  if (code !== null && code >= 500) return true;
  const name = (error.name ?? "").toLowerCase();
  if (["rate_limit_exceeded", "internal_server_error", "application_error", "concurrent_idempotent_requests"].includes(name)) return true;
  const msg = (error.message ?? "").toLowerCase();
  return /timeout|timed out|econnreset|enotfound|eai_again|socket hang up|network|fetch failed/.test(msg) && code === null;
}

/** Delay between sends for a requests-per-second budget. */
export function sendIntervalMs(ratePerSecond: number): number {
  const r = Math.max(0.1, Math.min(50, ratePerSecond || 2));
  return Math.ceil(1000 / r);
}
