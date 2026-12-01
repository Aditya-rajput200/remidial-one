import "server-only";
import { prisma } from "@/lib/db/prisma";
import { PLATFORM_TIMEZONE, formatClassTime, zonedInstant, zonedParts } from "@/lib/time/platform";
import { parseSlot, formatSlot, type ParsedSlot } from "./slots";
import { teachesClass, classLabel } from "./classes";

/**
 * Teacher recommendations for a subject + class + preferred slots, ranked the
 * way the brief asks:
 *
 *   P1  teaches the subject and class, free in the FIRST preferred slot
 *   P2  teaches the subject and class, free in the 2nd or 3rd slot
 *   P3  teaches the subject and class, free only at other times
 *
 * "Free" is computed from real data only: declared weekly availability,
 * existing active classes AND scheduled demos, date-specific leave, the
 * per-day class cap and the weekly-hours cap. A teacher with no declared
 * availability is reported as "not declared" — never as available.
 * Within a priority, lighter workload ranks first, then better feedback.
 */

export type SlotStatus = "AVAILABLE" | "OCCUPIED" | "FULL" | "OUTSIDE_HOURS" | "NOT_DECLARED" | "INVALID";

export type SlotCheck = {
  slot: string;
  label: string;
  status: SlotStatus;
  /** First concrete free start in the horizon, when AVAILABLE. */
  nextStart: string | null;
  nextStartLabel: string | null;
};

export type TeacherMatch = {
  mentorId: string;
  name: string;
  accountActive: boolean;
  subjects: string[];
  gradeBands: string[];
  teachesSubject: boolean;
  teachesClass: boolean | null;
  availabilityDeclared: boolean;
  activeStudents: number;
  maxStudents: number | null;
  atCapacity: boolean;
  weeklyBookedHours: number;
  maxHoursPerWeek: number | null;
  averageRating: number | null;
  ratingCount: number;
  slots: SlotCheck[];
  /** Earliest free 1-slot opening in declared hours, for P3 teachers. */
  alternativeStart: string | null;
  alternativeStartLabel: string | null;
  priority: 1 | 2 | 3 | null;
  reasons: string[];
};

export type MatchInput = {
  subjectId: string;
  classLabel?: string | null;
  preferredSlots: string[];
  durationMinutes: number;
  /** How far ahead to look for a concrete free date. */
  horizonDays?: number;
  /** Include teachers who don't list the subject (priority null). */
  includeAll?: boolean;
};

const DAY_MS = 86_400_000;
const MIN_LEAD_MS = 2 * 60 * 60 * 1000; // nothing bookable within the next 2 hours

type Busy = { mentorId: string; start: number; end: number };

export async function recommendTeachers(input: MatchInput): Promise<{ subjectName: string; teachers: TeacherMatch[] }> {
  const horizonDays = Math.min(Math.max(input.horizonDays ?? 14, 1), 28);
  const subject = await prisma.subject.findUnique({ where: { id: input.subjectId }, select: { id: true, name: true } });
  if (!subject) return { subjectName: "", teachers: [] };

  const now = Date.now();
  const from = new Date(now + MIN_LEAD_MS);
  const to = new Date(now + horizonDays * DAY_MS);

  const mentors = await prisma.mentorProfile.findMany({
    // Same assignability rule as student onboarding (lib/students/onboarding.ts).
    where: {
      status: { in: ["ACTIVE", "VERIFIED"] },
      ...(input.includeAll ? {} : { subjects: { some: { id: subject.id } } }),
    },
    select: {
      id: true,
      maxStudents: true,
      maxClassesPerDay: true,
      availabilityHoursPerWeek: true,
      user: { select: { name: true, status: true } },
      subjects: { select: { id: true, name: true } },
      grades: { select: { name: true, range: true } },
      availability: { select: { dayOfWeek: true, startHour: true, endHour: true } },
      unavailability: {
        where: { endsAt: { gt: from }, startsAt: { lt: to } },
        select: { startsAt: true, endsAt: true },
      },
      _count: { select: { requirements: { where: { status: "ACTIVE" } } } },
    },
    orderBy: { user: { name: "asc" } },
  });
  if (mentors.length === 0) return { subjectName: subject.name, teachers: [] };
  const ids = mentors.map((m) => m.id);

  const [bookings, demos, ratings] = await Promise.all([
    prisma.booking.findMany({
      where: { mentorId: { in: ids }, status: { in: ["PENDING", "CONFIRMED"] }, scheduledAt: { lt: to, gte: new Date(now - DAY_MS) } },
      select: { mentorId: true, scheduledAt: true, durationMinutes: true },
    }),
    prisma.demoClass.findMany({
      where: { mentorId: { in: ids }, status: "SCHEDULED", scheduledAt: { lt: to, gte: new Date(now - DAY_MS) } },
      select: { mentorId: true, scheduledAt: true, durationMinutes: true },
    }),
    prisma.classFeedback.groupBy({
      by: ["mentorId"],
      where: { mentorId: { in: ids } },
      _avg: { overall: true },
      _count: { _all: true },
    }),
  ]);

  const busyByMentor = new Map<string, Busy[]>();
  for (const b of [...bookings, ...demos]) {
    const start = b.scheduledAt.getTime();
    const list = busyByMentor.get(b.mentorId) ?? [];
    list.push({ mentorId: b.mentorId, start, end: start + b.durationMinutes * 60_000 });
    busyByMentor.set(b.mentorId, list);
  }
  for (const m of mentors) {
    const list = busyByMentor.get(m.id) ?? [];
    for (const u of m.unavailability) list.push({ mentorId: m.id, start: u.startsAt.getTime(), end: u.endsAt.getTime() });
    busyByMentor.set(m.id, list);
  }
  const ratingBy = new Map(ratings.map((r) => [r.mentorId, { avg: r._avg.overall, count: r._count._all }]));

  const parsed = input.preferredSlots.map((raw) => ({ raw, slot: parseSlot(raw) }));
  const days = calendarDays(from, horizonDays);

  const teachers: TeacherMatch[] = mentors.map((m) => {
    const busy = busyByMentor.get(m.id) ?? [];
    const declared = m.availability.length > 0;
    const weekEnd = now + 7 * DAY_MS;
    const weeklyBookedMinutes = busy
      .filter((b) => b.start >= now && b.start < weekEnd && !isLeave(b, m.unavailability))
      .reduce((sum, b) => sum + (b.end - b.start) / 60_000, 0);
    const hoursCapHit = m.availabilityHoursPerWeek != null && weeklyBookedMinutes / 60 >= m.availabilityHoursPerWeek;

    const ctx: MentorCtx = {
      busy,
      availability: m.availability,
      maxClassesPerDay: m.maxClassesPerDay,
      hoursCapHit,
      leave: m.unavailability,
    };

    const slots: SlotCheck[] = parsed.map(({ raw, slot }) =>
      slot ? checkSlot(ctx, slot, days, input.durationMinutes, from.getTime()) : invalidSlot(raw),
    );

    const teachesSubject = m.subjects.some((s) => s.id === subject.id);
    const classMatch = teachesClass(input.classLabel, m.grades.map((g) => g.range));
    const eligible = teachesSubject && classMatch !== false;
    const atCapacity = m.maxStudents != null && m._count.requirements >= m.maxStudents;

    let alternative: Date | null = null;
    if (declared) alternative = firstOpening(ctx, days, input.durationMinutes, from.getTime());

    let priority: TeacherMatch["priority"] = null;
    if (eligible && !atCapacity) {
      if (slots[0]?.status === "AVAILABLE") priority = 1;
      else if (slots.slice(1).some((s) => s.status === "AVAILABLE")) priority = 2;
      else priority = 3;
    }

    const rating = ratingBy.get(m.id);
    const reasons = buildReasons({
      name: m.user.name,
      subjectName: subject.name,
      classLabel: input.classLabel,
      teachesSubject,
      classMatch,
      slots,
      declared,
      atCapacity,
      hoursCapHit,
      alternative,
      activeStudents: m._count.requirements,
      maxStudents: m.maxStudents,
    });

    return {
      mentorId: m.id,
      name: m.user.name,
      accountActive: m.user.status === "ACTIVE",
      subjects: m.subjects.map((s) => s.name),
      gradeBands: m.grades.map((g) => g.name),
      teachesSubject,
      teachesClass: classMatch,
      availabilityDeclared: declared,
      activeStudents: m._count.requirements,
      maxStudents: m.maxStudents,
      atCapacity,
      weeklyBookedHours: Math.round((weeklyBookedMinutes / 60) * 10) / 10,
      maxHoursPerWeek: m.availabilityHoursPerWeek,
      averageRating: rating?.avg != null ? Math.round(rating.avg * 10) / 10 : null,
      ratingCount: rating?.count ?? 0,
      slots,
      alternativeStart: alternative?.toISOString() ?? null,
      alternativeStartLabel: alternative ? formatClassTime(alternative) : null,
      priority,
      reasons,
    };
  });

  teachers.sort((a, b) => {
    const pa = a.priority ?? 9;
    const pb = b.priority ?? 9;
    if (pa !== pb) return pa - pb;
    if (a.activeStudents !== b.activeStudents) return a.activeStudents - b.activeStudents;
    return (b.averageRating ?? 0) - (a.averageRating ?? 0);
  });

  return { subjectName: subject.name, teachers };
}

// ---------------------------------------------------------------------------

type MentorCtx = {
  busy: Busy[];
  availability: { dayOfWeek: number; startHour: number; endHour: number }[];
  maxClassesPerDay: number | null;
  hoursCapHit: boolean;
  leave: { startsAt: Date; endsAt: Date }[];
};

type CalDay = { year: number; month: number; day: number; dayOfWeek: number };

function isLeave(b: Busy, leave: { startsAt: Date; endsAt: Date }[]) {
  return leave.some((l) => l.startsAt.getTime() === b.start && l.endsAt.getTime() === b.end);
}

/** The next N calendar days on the platform clock, starting from `from`. */
function calendarDays(from: Date, count: number): CalDay[] {
  const out: CalDay[] = [];
  const seen = new Set<string>();
  for (let i = 0; out.length < count && i < count + 2; i += 1) {
    const p = zonedParts(new Date(from.getTime() + i * DAY_MS), PLATFORM_TIMEZONE);
    const key = `${p.year}-${p.month}-${p.day}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ year: p.year, month: p.month, day: p.day, dayOfWeek: p.dayOfWeek });
  }
  return out;
}

function inDeclaredHours(ctx: MentorCtx, dayOfWeek: number, startMin: number, endMin: number) {
  return ctx.availability.some(
    (w) => w.dayOfWeek === dayOfWeek && w.startHour * 60 <= startMin && w.endHour * 60 >= endMin,
  );
}

function overlapsBusy(ctx: MentorCtx, start: number, end: number) {
  return ctx.busy.some((b) => b.start < end && b.end > start);
}

function classesThatDay(ctx: MentorCtx, day: CalDay) {
  const dayStart = zonedInstant(day.year, day.month, day.day, 0).getTime();
  const dayEnd = dayStart + DAY_MS;
  return ctx.busy.filter((b) => b.start >= dayStart && b.start < dayEnd && !isLeave(b, ctx.leave)).length;
}

function checkSlot(ctx: MentorCtx, slot: ParsedSlot, days: CalDay[], durationMinutes: number, earliest: number): SlotCheck {
  const length = Math.min(durationMinutes, slot.endMinutes - slot.startMinutes);
  let sawInHours = false;
  let sawOccupied = false;
  let sawFull = false;

  for (const day of days) {
    if (slot.dayOfWeek !== null && day.dayOfWeek !== slot.dayOfWeek) continue;
    const start = zonedInstant(day.year, day.month, day.day, slot.startMinutes);
    const startMs = start.getTime();
    if (startMs < earliest) continue;
    if (ctx.availability.length > 0 && !inDeclaredHours(ctx, day.dayOfWeek, slot.startMinutes, slot.startMinutes + length)) {
      continue;
    }
    sawInHours = true;
    if (overlapsBusy(ctx, startMs, startMs + length * 60_000)) {
      sawOccupied = true;
      continue;
    }
    if (ctx.hoursCapHit || (ctx.maxClassesPerDay != null && classesThatDay(ctx, day) >= ctx.maxClassesPerDay)) {
      sawFull = true;
      continue;
    }
    if (ctx.availability.length === 0) {
      // Free of bookings, but the teacher never said they work then.
      continue;
    }
    return {
      slot: slot.raw,
      label: formatSlot(slot.raw),
      status: "AVAILABLE",
      nextStart: start.toISOString(),
      nextStartLabel: formatClassTime(start),
    };
  }

  let status: SlotStatus;
  if (ctx.availability.length === 0) status = sawOccupied ? "OCCUPIED" : "NOT_DECLARED";
  else if (!sawInHours) status = "OUTSIDE_HOURS";
  else if (sawFull && !sawOccupied) status = "FULL";
  else status = "OCCUPIED";
  return { slot: slot.raw, label: formatSlot(slot.raw), status, nextStart: null, nextStartLabel: null };
}

function invalidSlot(raw: string): SlotCheck {
  return { slot: raw, label: raw, status: "INVALID", nextStart: null, nextStartLabel: null };
}

/** Earliest hour-aligned free start inside declared hours. */
function firstOpening(ctx: MentorCtx, days: CalDay[], durationMinutes: number, earliest: number): Date | null {
  for (const day of days) {
    const windows = ctx.availability.filter((w) => w.dayOfWeek === day.dayOfWeek).sort((a, b) => a.startHour - b.startHour);
    if (ctx.maxClassesPerDay != null && classesThatDay(ctx, day) >= ctx.maxClassesPerDay) continue;
    for (const w of windows) {
      for (let minute = w.startHour * 60; minute + durationMinutes <= w.endHour * 60; minute += 30) {
        const start = zonedInstant(day.year, day.month, day.day, minute).getTime();
        if (start < earliest) continue;
        if (!overlapsBusy(ctx, start, start + durationMinutes * 60_000)) return new Date(start);
      }
    }
  }
  return null;
}

function buildReasons(a: {
  name: string;
  subjectName: string;
  classLabel?: string | null;
  teachesSubject: boolean;
  classMatch: boolean | null;
  slots: SlotCheck[];
  declared: boolean;
  atCapacity: boolean;
  hoursCapHit: boolean;
  alternative: Date | null;
  activeStudents: number;
  maxStudents: number | null;
}): string[] {
  const out: string[] = [];
  const cls = a.classLabel ? classLabel(a.classLabel) : null;
  if (a.teachesSubject && a.classMatch === true) out.push(`Teaches ${cls} ${a.subjectName}.`);
  else if (a.teachesSubject && a.classMatch === null) out.push(`Teaches ${a.subjectName}; class range not recorded${cls ? ` for ${cls}` : ""}.`);
  else if (a.teachesSubject) out.push(`Teaches ${a.subjectName}, but not ${cls}.`);
  else out.push(`Doesn't list ${a.subjectName} among their subjects.`);

  const free = a.slots.findIndex((s) => s.status === "AVAILABLE");
  if (free === 0) out.push(`Available in the first preferred slot (${a.slots[0].label}).`);
  else if (free > 0) out.push(`Available in preferred slot #${free + 1} (${a.slots[free].label}).`);
  else if (a.slots.length > 0) {
    if (!a.declared) out.push("Hasn't declared weekly availability — confirm timing with them first.");
    else if (a.alternative) out.push(`Not free in the preferred slots; next opening ${formatClassTime(a.alternative)}.`);
    else out.push("No free time in the preferred slots or declared hours in the next two weeks.");
  }
  if (a.atCapacity) out.push(`At capacity (${a.activeStudents}/${a.maxStudents} students).`);
  else if (a.maxStudents != null) out.push(`${a.activeStudents}/${a.maxStudents} students assigned.`);
  else out.push(`${a.activeStudents} active student${a.activeStudents === 1 ? "" : "s"}.`);
  if (a.hoursCapHit) out.push("Weekly teaching-hours limit reached.");
  return out;
}
