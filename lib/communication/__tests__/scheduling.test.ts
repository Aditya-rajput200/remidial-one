import { describe, expect, it } from "vitest";
import { isTransientError, nextRetryAt, resolveScheduledAt, ScheduleError, sendIntervalMs } from "@/lib/communication/schedule";

const now = new Date("2026-12-06T06:00:00Z"); // 11:30 IST

describe("campaign scheduling", () => {
  it("converts an IST wall-clock time to the right UTC instant", () => {
    expect(resolveScheduledAt("2026-12-10", "17:30", "Asia/Kolkata", now).toISOString()).toBe("2026-12-10T12:00:00.000Z");
  });

  it("honours other time zones (incl. DST)", () => {
    expect(resolveScheduledAt("2027-07-01", "09:00", "America/New_York", now).toISOString()).toBe("2027-07-01T13:00:00.000Z");
    expect(resolveScheduledAt("2027-01-15", "09:00", "America/New_York", now).toISOString()).toBe("2027-01-15T14:00:00.000Z");
  });

  it("rejects the past, impossible dates and unknown zones", () => {
    expect(() => resolveScheduledAt("2026-12-06", "11:00", "Asia/Kolkata", now)).toThrow(ScheduleError);
    expect(() => resolveScheduledAt("2027-02-30", "10:00", "Asia/Kolkata", now)).toThrow(/doesn't exist/);
    expect(() => resolveScheduledAt("2027-01-01", "25:00", "Asia/Kolkata", now)).toThrow(ScheduleError);
    expect(() => resolveScheduledAt("2027-01-01", "10:00", "Mars/Olympus", now)).toThrow(/time zone/);
    expect(() => resolveScheduledAt("", "10:00", "Asia/Kolkata", now)).toThrow(/Pick a date/);
  });

  it("retry backoff grows and stops at the attempt limit", () => {
    expect(nextRetryAt(1, now, 4)!.getTime() - now.getTime()).toBe(60_000);
    expect(nextRetryAt(2, now, 4)!.getTime() - now.getTime()).toBe(300_000);
    expect(nextRetryAt(3, now, 4)!.getTime() - now.getTime()).toBe(1_800_000);
    expect(nextRetryAt(4, now, 4)).toBeNull();
  });

  it("classifies provider errors", () => {
    expect(isTransientError({ statusCode: 429 })).toBe(true);
    expect(isTransientError({ statusCode: 503 })).toBe(true);
    expect(isTransientError({ statusCode: 422, name: "validation_error" })).toBe(false);
    expect(isTransientError({ statusCode: 403, name: "invalid_from_address" })).toBe(false);
    expect(isTransientError({ message: "fetch failed" })).toBe(true);
  });

  it("throttles to the configured rate", () => {
    expect(sendIntervalMs(2)).toBe(500);
    expect(sendIntervalMs(10)).toBe(100);
    expect(sendIntervalMs(0)).toBe(500);
  });
});
