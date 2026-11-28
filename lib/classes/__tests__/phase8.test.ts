import { describe, expect, it } from "vitest";
import { addCalendarDays, buildSeriesDates, periodLengthInDays } from "@/lib/classes/recurrence";
import { formatCountdown, joinState, joinWindow } from "@/lib/classes/joinWindow";
import { decideJoin } from "@/lib/classes/joinAccess";
import { selectOverviewDay } from "@/lib/classes/overviewDay";
import { summarizeAttendance } from "@/lib/classes/sessionDetails";
import { aggregateProgress, type ProgressClassRow } from "@/lib/progress/aggregate";
import { zonedParts } from "@/lib/time/platform";

const IST = "Asia/Kolkata";
// 2026-12-01 is a Tuesday. 11:30Z = 17:00 IST.
const TUE_1700 = new Date("2026-12-01T11:30:00.000Z");
const at = (iso: string) => new Date(iso);
const minutes = (n: number) => n * 60_000;

// ---------------------------------------------------------------------------
describe("recurrence", () => {
  it("keeps the wall-clock time across a DST change", () => {
    // New York springs forward on 2027-03-14; 17:00 must stay 17:00.
    const start = at("2027-03-12T22:00:00.000Z"); // 17:00 EST
    const later = addCalendarDays(start, 4, "America/New_York");
    const parts = zonedParts(later, "America/New_York");
    expect([parts.day, parts.hour, parts.minute]).toEqual([16, 17, 0]);
  });

  it("builds a daily week at the same time", () => {
    const dates = buildSeriesDates({ start: TUE_1700, period: "1W", daysOfWeek: [0, 1, 2, 3, 4, 5, 6], timeZone: IST });
    expect(dates).toHaveLength(7);
    expect(dates.every((d) => zonedParts(d, IST).hour === 17)).toBe(true);
  });

  it("drops unticked weekdays — daily except Sunday", () => {
    const dates = buildSeriesDates({ start: TUE_1700, period: "2W", daysOfWeek: [1, 2, 3, 4, 5, 6], timeZone: IST });
    expect(dates).toHaveLength(12);
    expect(dates.some((d) => zonedParts(d, IST).dayOfWeek === 0)).toBe(false);
  });

  it("treats 1D as a single class", () => {
    expect(buildSeriesDates({ start: TUE_1700, period: "1D", daysOfWeek: [2], timeZone: IST })).toHaveLength(1);
  });

  it("returns nothing when no selected weekday falls in the period", () => {
    // 1 day starting Tuesday, but only Sunday ticked.
    expect(buildSeriesDates({ start: TUE_1700, period: "1D", daysOfWeek: [0], timeZone: IST })).toEqual([]);
  });

  it("measures a month as a calendar month, clamped at month end", () => {
    expect(periodLengthInDays(TUE_1700, "1M", IST)).toBe(31); // 1 Dec -> 1 Jan
    expect(periodLengthInDays(TUE_1700, "2M", IST)).toBe(62); // 1 Dec -> 1 Feb
    // 31 Jan + 1 month is 28 Feb (2027 isn't a leap year), not 3 Mar.
    expect(periodLengthInDays(at("2027-01-31T11:30:00.000Z"), "1M", IST)).toBe(28);
  });
});

// ---------------------------------------------------------------------------
describe("join window", () => {
  const start = TUE_1700;

  it("opens 15 minutes before and closes 30 minutes after the end", () => {
    const { opensAt, closesAt } = joinWindow(start, 60);
    expect(opensAt.getTime()).toBe(start.getTime() - minutes(15));
    expect(closesAt.getTime()).toBe(start.getTime() + minutes(90));
  });

  it("is locked, open, then closed", () => {
    expect(joinState(start, 60, new Date(start.getTime() - minutes(16)))).toBe("locked");
    expect(joinState(start, 60, new Date(start.getTime() - minutes(15)))).toBe("open");
    expect(joinState(start, 60, new Date(start.getTime() + minutes(90)))).toBe("open");
    expect(joinState(start, 60, new Date(start.getTime() + minutes(91)))).toBe("closed");
  });

  it("refuses a cancelled or moved class even inside the window", () => {
    const inWindow = new Date(start.getTime() + minutes(5));
    expect(decideJoin({ status: "CANCELLED", scheduledAt: start, durationMinutes: 60 }, inWindow)).toMatchObject({
      ok: false,
      code: "CLASS_NOT_ACTIVE",
    });
    expect(decideJoin({ status: "RESCHEDULED", scheduledAt: start, durationMinutes: 60 }, inWindow).ok).toBe(false);
  });

  it("refuses early with the opening time, and bounds the token to the window", () => {
    const early = decideJoin({ status: "CONFIRMED", scheduledAt: start, durationMinutes: 60 }, at("2026-12-01T10:00:00Z"));
    expect(early).toMatchObject({ ok: false, code: "JOIN_LOCKED", opensAt: "2026-12-01T11:15:00.000Z" });

    const now = new Date(start.getTime() - minutes(10));
    const open = decideJoin({ status: "CONFIRMED", scheduledAt: start, durationMinutes: 60 }, now);
    expect(open.ok).toBe(true);
    if (open.ok) expect(Math.round(open.ttlSeconds / 60)).toBe(100); // 10 before + 60 + 30
  });

  it("formats the countdown on the locked button", () => {
    const now = at("2026-12-01T10:00:00Z");
    expect(formatCountdown(new Date(now.getTime() + 30_000), now)).toBe("in under a minute");
    expect(formatCountdown(new Date(now.getTime() + minutes(4)), now)).toBe("in 4 min");
    expect(formatCountdown(new Date(now.getTime() + minutes(125)), now)).toBe("in 2 h 5 min");
  });
});

// ---------------------------------------------------------------------------
describe("overview day", () => {
  const cls = (iso: string, status = "upcoming", durationMinutes = 60) => ({ date: iso, durationMinutes, status });

  it("shows today before 10 pm while a class is still to come", () => {
    const now = at("2026-12-01T08:30:00Z"); // 14:00 IST
    const sessions = [cls("2026-12-01T11:30:00Z"), cls("2026-12-02T11:30:00Z")];
    const day = selectOverviewDay(sessions, now, IST);
    expect(day).toMatchObject({ kind: "today", label: "Today" });
    if (day.kind === "today") expect(day.classes).toHaveLength(1);
  });

  it("moves to tomorrow once today's classes are over", () => {
    const now = at("2026-12-01T13:00:00Z"); // 18:30 IST, the 17:00 class ended at 18:00
    const sessions = [cls("2026-12-01T11:30:00Z"), cls("2026-12-02T11:30:00Z")];
    expect(selectOverviewDay(sessions, now, IST)).toMatchObject({ kind: "next", label: "Tomorrow", isTomorrow: true });
  });

  it("moves to tomorrow once the teacher has completed today's class, even before its end", () => {
    const now = at("2026-12-01T12:00:00Z"); // 17:30 IST, mid-class but marked complete
    const sessions = [cls("2026-12-01T11:30:00Z", "completed"), cls("2026-12-02T11:30:00Z")];
    expect(selectOverviewDay(sessions, now, IST)).toMatchObject({ kind: "next", label: "Tomorrow" });
  });

  it("moves on after 10 pm even if a later class is still ahead tonight", () => {
    const now = at("2026-12-01T16:35:00Z"); // 22:05 IST; class at 23:00, room opens 22:45
    const sessions = [cls("2026-12-01T17:30:00Z"), cls("2026-12-02T11:30:00Z")];
    expect(selectOverviewDay(sessions, now, IST)).toMatchObject({ kind: "next", label: "Tomorrow" });
  });

  it("keeps today after 10 pm while a class is live", () => {
    const now = at("2026-12-01T17:40:00Z"); // 23:10 IST, inside the 23:00 class
    const sessions = [cls("2026-12-01T17:30:00Z"), cls("2026-12-02T11:30:00Z")];
    expect(selectOverviewDay(sessions, now, IST)).toMatchObject({ kind: "today" });
  });

  it("names the next class day when tomorrow is empty", () => {
    const now = at("2026-12-01T13:00:00Z");
    const sessions = [cls("2026-12-04T11:30:00Z"), cls("2026-12-04T13:30:00Z")];
    const day = selectOverviewDay(sessions, now, IST);
    expect(day).toMatchObject({ kind: "next", isTomorrow: false, label: "Friday, 4 Dec" });
    if (day.kind === "next") expect(day.classes).toHaveLength(2);
  });

  it("ignores cancelled classes and reports none when nothing is ahead", () => {
    const now = at("2026-12-01T08:30:00Z");
    expect(selectOverviewDay([cls("2026-12-01T11:30:00Z", "cancelled")], now, IST)).toEqual({ kind: "none" });
  });
});

// ---------------------------------------------------------------------------
describe("session attendance summary", () => {
  const context = {
    scheduledAt: TUE_1700,
    durationMinutes: 60,
    studentUserId: "student",
    mentorUserId: "teacher",
    until: new Date(TUE_1700.getTime() + minutes(90)),
  };
  const after = (n: number) => new Date(TUE_1700.getTime() + minutes(n));

  it("counts minutes, joins, lateness and time together", () => {
    const summary = summarizeAttendance(
      [
        { userId: "teacher", userName: "T", joinedAt: after(-5), leftAt: after(60) },
        { userId: "student", userName: "S", joinedAt: after(10), leftAt: after(30) },
        { userId: "student", userName: "S", joinedAt: after(35), leftAt: after(60) }, // reconnect
        { userId: "admin", userName: "A", joinedAt: after(20), leftAt: after(25) },
      ],
      context,
    );

    expect(summary.participantCount).toBe(3);
    const student = summary.participants.find((p) => p.role === "student")!;
    expect(student).toMatchObject({ joins: 2, connectedMinutes: 45, lateByMinutes: 10 });
    expect(summary.participants.find((p) => p.role === "teacher")!.lateByMinutes).toBe(0);
    expect(summary.participants.find((p) => p.role === "moderator")!.connectedMinutes).toBe(5);
    expect(summary.togetherMinutes).toBe(45);
    expect(summary.roomOpenMinutes).toBe(65);
  });

  it("caps a connection that never sent 'leave' at the room's close", () => {
    const summary = summarizeAttendance(
      [{ userId: "student", userName: "S", joinedAt: after(0), leftAt: null }],
      context,
    );
    expect(summary.participants[0].connectedMinutes).toBe(90);
    expect(summary.teacherPresent).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe("progress aggregation", () => {
  const now = at("2026-12-10T12:00:00Z");
  const row = (overrides: Partial<ProgressClassRow>): ProgressClassRow => ({
    id: Math.random().toString(36),
    scheduledAt: at("2026-12-01T11:30:00Z"),
    status: "COMPLETED",
    subjectId: "math",
    subjectName: "Mathematics",
    mentorName: "T",
    plannedTopic: null,
    score: null,
    report: null,
    homework: [],
    ...overrides,
  });
  const report = (overrides: Partial<NonNullable<ProgressClassRow["report"]>> = {}) => ({
    attendance: "PRESENT" as const,
    topicsCovered: [],
    understanding: null,
    participation: null,
    strengths: null,
    improvements: null,
    remarks: null,
    submittedAt: at("2026-12-01T13:00:00Z"),
    ...overrides,
  });

  it("returns nulls, not zeros or made-up numbers, when nothing is recorded", () => {
    const result = aggregateProgress([row({ status: "CONFIRMED", scheduledAt: at("2026-12-12T11:30:00Z") })], now);
    const math = result.subjects[0];
    expect(math.averageUnderstanding).toBeNull();
    expect(math.averageScore).toBeNull();
    expect(math.classesUpcoming).toBe(1);
    expect(math.attendance.reported).toBe(0);
  });

  it("averages only what teachers recorded, and dedupes topics in order", () => {
    const result = aggregateProgress(
      [
        row({ score: 8, report: report({ understanding: 4, topicsCovered: ["Fractions", "Decimals"] }) }),
        row({
          scheduledAt: at("2026-12-02T11:30:00Z"),
          score: 6,
          report: report({ understanding: 2, topicsCovered: ["decimals", "Ratios"], submittedAt: at("2026-12-02T13:00:00Z") }),
        }),
        row({ scheduledAt: at("2026-12-03T11:30:00Z"), report: report({ submittedAt: at("2026-12-03T13:00:00Z") }) }),
      ],
      now,
    );
    const math = result.subjects[0];
    expect(math.averageUnderstanding).toBe(3);
    expect(math.averageScore).toBe(7);
    expect(math.topicsCovered).toEqual(["Fractions", "Decimals", "Ratios"]);
  });

  it("keeps the most recent non-empty remark rather than a later blank", () => {
    const result = aggregateProgress(
      [
        row({ report: report({ strengths: "Quick at mental maths", submittedAt: at("2026-12-01T13:00:00Z") }) }),
        row({ scheduledAt: at("2026-12-02T11:30:00Z"), report: report({ submittedAt: at("2026-12-02T13:00:00Z") }) }),
      ],
      now,
    );
    expect(result.subjects[0].latest.strengths).toBe("Quick at mental maths");
  });

  it("counts missed classes, pending reports and overdue homework; ignores cancelled", () => {
    const result = aggregateProgress(
      [
        row({ status: "NO_SHOW", report: report({ attendance: "ABSENT" }) }),
        row({ status: "CONFIRMED", scheduledAt: at("2026-12-09T11:30:00Z") }), // happened, no report
        row({ status: "CANCELLED", report: report() }),
        row({ homework: [{ status: "ASSIGNED", dueAt: at("2026-12-05T00:00:00Z") }, { status: "REVIEWED", dueAt: null }] }),
      ],
      now,
    );
    const math = result.subjects[0];
    expect(math.classesMissed).toBe(1);
    expect(math.reportsPending).toBe(1);
    expect(math.attendance.absent).toBe(1);
    expect(math.homework).toEqual({ assigned: 2, submitted: 0, reviewed: 1, overdue: 1 });
    expect(result.totals.homeworkDone).toBe(1);
  });
});
