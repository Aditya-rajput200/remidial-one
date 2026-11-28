import { describe, expect, it } from "vitest";
import { isWithinAvailability } from "@/lib/classes/scheduling";
import { zonedParts } from "@/lib/time/platform";

// The platform clock defaults to Asia/Kolkata (UTC+5:30, no DST), so the UTC
// instants below are written as "IST time minus 5:30" and spelled out in the
// test names. 2026-12-01 is a Tuesday (dayOfWeek 2).
const TUESDAY_1700_IST = new Date("2026-12-01T11:30:00.000Z");
const TUESDAY_2330_IST = new Date("2026-12-01T18:00:00.000Z");
const WEDNESDAY_1700_IST = new Date("2026-12-02T11:30:00.000Z");

describe("zonedParts", () => {
  it("reads a UTC instant on the platform clock, not the host clock", () => {
    const parts = zonedParts(TUESDAY_1700_IST, "Asia/Kolkata");
    expect(parts).toMatchObject({ dayOfWeek: 2, hour: 17, minute: 0, year: 2026, month: 12, day: 1 });
  });

  it("rolls the civil date forward when the zone is ahead of UTC", () => {
    // 20:00 UTC on the 1st is 01:30 on the 2nd in IST.
    const parts = zonedParts(new Date("2026-12-01T20:00:00.000Z"), "Asia/Kolkata");
    expect(parts).toMatchObject({ dayOfWeek: 3, hour: 1, minute: 30, day: 2 });
  });

  it("reports midnight as hour 0, never 24", () => {
    expect(zonedParts(new Date("2026-12-01T18:30:00.000Z"), "Asia/Kolkata").hour).toBe(0);
  });
});

describe("isWithinAvailability", () => {
  const tuesdayEvening = [{ dayOfWeek: 2, startHour: 16, endHour: 20 }];

  it("allows anything when the teacher has declared nothing", () => {
    // Most live mentors have no availability rows; refusing them all would
    // make scheduling impossible, so "nothing declared" contradicts nothing.
    expect(isWithinAvailability([], TUESDAY_1700_IST, 60)).toBe(true);
  });

  it("accepts a class fully inside a declared window", () => {
    expect(isWithinAvailability(tuesdayEvening, TUESDAY_1700_IST, 60)).toBe(true);
  });

  it("accepts a class ending exactly on the boundary", () => {
    // 19:00 IST + 60min = 20:00, equal to endHour.
    expect(isWithinAvailability(tuesdayEvening, new Date("2026-12-01T13:30:00.000Z"), 60)).toBe(true);
  });

  it("rejects a class that runs past the end of the window", () => {
    // 19:30 IST + 60min = 20:30, past endHour 20.
    expect(isWithinAvailability(tuesdayEvening, new Date("2026-12-01T14:00:00.000Z"), 60)).toBe(false);
  });

  it("rejects a class starting before the window opens", () => {
    // 15:00 IST, before startHour 16.
    expect(isWithinAvailability(tuesdayEvening, new Date("2026-12-01T09:30:00.000Z"), 60)).toBe(false);
  });

  it("rejects the right weekday's window applied to the wrong day", () => {
    expect(isWithinAvailability(tuesdayEvening, WEDNESDAY_1700_IST, 60)).toBe(false);
  });

  it("rejects a class that crosses midnight", () => {
    // A window can't span two civil days, so this can never be "inside" one.
    const lateWindow = [{ dayOfWeek: 2, startHour: 23, endHour: 24 }];
    expect(isWithinAvailability(lateWindow, TUESDAY_2330_IST, 60)).toBe(false);
  });

  it("accepts when any one of several windows covers the class", () => {
    const windows = [
      { dayOfWeek: 2, startHour: 6, endHour: 9 },
      { dayOfWeek: 2, startHour: 16, endHour: 20 },
    ];
    expect(isWithinAvailability(windows, TUESDAY_1700_IST, 60)).toBe(true);
  });

  it("rejects a class that straddles the gap between two windows", () => {
    const windows = [
      { dayOfWeek: 2, startHour: 16, endHour: 18 },
      { dayOfWeek: 2, startHour: 19, endHour: 21 },
    ];
    // 17:30 IST + 120min = 19:30 — inside neither window on its own.
    expect(isWithinAvailability(windows, new Date("2026-12-01T12:00:00.000Z"), 120)).toBe(false);
  });
});
