import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { userHasPermission } from "@/lib/auth/rbac";
import { recordAuditLog, recordAuditLogs } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification } from "@/lib/notifications/create";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import {
  classCancelledEmail,
  classRescheduledEmail,
  classScheduledEmail,
  classTimetableEmail,
} from "@/lib/email/templates";
import { SchedulingConflictError, SchedulingValidationError } from "@/lib/classes/errors";
import {
  MAX_SERIES_LENGTH,
  SCHEDULE_PERIOD_LABELS,
  buildSeriesDates,
  type SchedulePeriod,
} from "@/lib/classes/recurrence";
import { refreshPackageStatus, resolveCoverage } from "@/lib/payments/balance";
import { PLATFORM_TIMEZONE, formatClassTime, timeZoneLabel, zonedParts } from "@/lib/time/platform";
import type { Prisma, User } from "@/lib/generated/prisma/client";

/**
 * Counsellor-led class scheduling (docs/enhancement-audit-and-plan.md Phase 5).
 *
 * A class is always scheduled against a StudentSubjectRequirement, which is
 * where the subject and the assigned teacher come from — so a class can never
 * exist for a subject nobody teaches, and the student/teacher pairing on a
 * booking always matches the enrolled assignment.
 *
 * Two kinds of check, deliberately different in strength:
 *  - **Conflicts are hard.** The brief requires preventing a slot where the
 *    teacher or the student already has a class, so an overlap refuses.
 *  - **Teacher availability is advisory.** Most live mentors have declared no
 *    availability at all, so refusing outside declared hours would make
 *    scheduling impossible. Out-of-hours slots come back as warnings.
 *
 * A recurring series is validated in full before anything is written: either
 * every date is schedulable or none is created. A half-written series is worse
 * than a clear refusal naming the dates that clash.
 */

// Which statuses occupy a slot is expressed once, in the SQL of
// findActiveBookingsInRange() below ('PENDING','CONFIRMED') — the same predicate as the two
// partial unique indexes in the migrations. CANCELLED, RESCHEDULED and
// COMPLETED all free the slot again.

export type ScheduleInput = {
  requirementId: string;
  /** The first class; its wall-clock time is the time of every class in the series. */
  scheduledAt: Date;
  durationMinutes: number;
  /** How long the timetable runs. "1D" is a single class. */
  period: SchedulePeriod;
  /** Weekdays to include, 0 = Sunday. All seven = daily. */
  daysOfWeek: number[];
  plannedTopic?: string;
  note?: string;
};

export type ScheduledClass = {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
};

export type ScheduleResult = {
  classes: ScheduledClass[];
  /** Set when more than one class was created, so the UI can say "timetable". */
  seriesId: string | null;
  warnings: string[];
};

type RequirementContext = Awaited<ReturnType<typeof loadRequirement>>;

async function loadRequirement(requirementId: string) {
  const requirement = await prisma.studentSubjectRequirement.findUnique({
    where: { id: requirementId },
    select: {
      id: true,
      status: true,
      gradeLabel: true,
      classesPerWeek: true,
      subject: { select: { id: true, name: true } },
      student: {
        select: {
          id: true,
          grade: true,
          user: { select: { id: true, name: true, email: true, timezone: true } },
          parentLinks: {
            where: { status: "APPROVED" },
            select: { parent: { select: { user: { select: { id: true, name: true, email: true } } } } },
          },
        },
      },
      assignedMentor: {
        select: {
          id: true,
          status: true,
          user: { select: { id: true, name: true, email: true, timezone: true } },
          availability: { select: { dayOfWeek: true, startHour: true, endHour: true } },
        },
      },
    },
  });

  if (!requirement) throw new SchedulingValidationError("That subject enrollment no longer exists.");
  if (requirement.status !== "ACTIVE") {
    throw new SchedulingValidationError(
      `${requirement.subject.name} is ${requirement.status.toLowerCase()} for this student — reactivate it before scheduling classes.`,
    );
  }
  if (!requirement.assignedMentor) {
    throw new SchedulingValidationError(
      `Assign a teacher for ${requirement.subject.name} before scheduling a class.`,
    );
  }
  if (requirement.assignedMentor.status !== "ACTIVE" && requirement.assignedMentor.status !== "VERIFIED") {
    throw new SchedulingValidationError(
      `${requirement.assignedMentor.user.name}'s application is ${requirement.assignedMentor.status
        .toLowerCase()
        .replace(/_/g, " ")} — they can't take classes yet.`,
    );
  }

  return requirement;
}

// The advance-payment gate now lives in lib/payments/balance.ts
// (resolveCoverage). It refuses when a student is on packages but has no
// balance, and warns — rather than refusing — for a student who has never had
// a package, so the classes that predate advance payment keep working. See
// STRICT_ADVANCE_PAYMENT there for the hard switch.

function endOf(start: Date, durationMinutes: number) {
  return new Date(start.getTime() + durationMinutes * 60_000);
}

type ActiveBooking = { id: string; scheduledAt: Date; durationMinutes: number; who: string; counterpart: string };

/**
 * Every active class either party has anywhere inside [from, to) — fetched
 * once for a whole series, then checked in memory. A two-month daily
 * timetable is ~60 dates; one indexed range query beats 60 round trips to the
 * database, and the overlap predicate is identical to the per-slot version
 * this replaced (two intervals overlap when each starts before the other
 * ends). The partial unique indexes still catch the exact-instant race
 * between two concurrent requests.
 */
async function findActiveBookingsInRange(args: {
  mentorId: string;
  studentId: string;
  from: Date;
  to: Date;
  excludeBookingId?: string;
}): Promise<ActiveBooking[]> {
  return prisma.$queryRaw<ActiveBooking[]>`
    SELECT b."id",
           b."scheduledAt",
           b."durationMinutes",
           CASE WHEN b."mentorId" = ${args.mentorId} THEN 'teacher' ELSE 'student' END AS "who",
           s."name" AS "counterpart"
      FROM "Booking" b
      JOIN "Subject" s ON s."id" = b."subjectId"
     WHERE b."status" IN ('PENDING', 'CONFIRMED')
       AND (b."mentorId" = ${args.mentorId} OR b."studentId" = ${args.studentId})
       AND (${args.excludeBookingId ?? null}::text IS NULL OR b."id" <> ${args.excludeBookingId ?? null}::text)
       AND b."scheduledAt" < ${args.to}
       AND (b."scheduledAt" + (b."durationMinutes" * INTERVAL '1 minute')) > ${args.from}
    UNION ALL
    -- A teacher's demo classes for leads hold their time too (2026-12-01).
    SELECT d."id",
           d."scheduledAt",
           d."durationMinutes",
           'teacher' AS "who",
           ('a ' || s."name" || ' demo class') AS "counterpart"
      FROM "DemoClass" d
      JOIN "Subject" s ON s."id" = d."subjectId"
     WHERE d."status" = 'SCHEDULED'
       AND d."mentorId" = ${args.mentorId}
       AND d."scheduledAt" < ${args.to}
       AND (d."scheduledAt" + (d."durationMinutes" * INTERVAL '1 minute')) > ${args.from}
    UNION ALL
    -- Date-specific leave is a hard block, unlike the advisory weekly windows.
    SELECT u."id",
           u."startsAt" AS "scheduledAt",
           GREATEST(1, CEIL(EXTRACT(EPOCH FROM (u."endsAt" - u."startsAt")) / 60))::int AS "durationMinutes",
           'teacher' AS "who",
           ('marked themselves unavailable' || COALESCE(' (' || u."reason" || ')', '')) AS "counterpart"
      FROM "MentorUnavailability" u
     WHERE u."mentorId" = ${args.mentorId}
       AND u."startsAt" < ${args.to}
       AND u."endsAt" > ${args.from}`;
}

function overlaps(aStart: Date, aMinutes: number, bStart: Date, bMinutes: number) {
  return aStart < endOf(bStart, bMinutes) && endOf(aStart, aMinutes) > bStart;
}

/**
 * Declared weekly availability, read on the platform clock (see
 * lib/time/platform.ts). Exported for lib/classes/__tests__ — it is the one
 * piece of non-trivial pure logic in the scheduler.
 */
export function isWithinAvailability(
  availability: { dayOfWeek: number; startHour: number; endHour: number }[],
  start: Date,
  durationMinutes: number,
): boolean {
  if (availability.length === 0) return true; // nothing declared — nothing to contradict
  const startParts = zonedParts(start);
  const endParts = zonedParts(endOf(start, durationMinutes));

  // A class that crosses midnight can't sit inside a single day's window.
  if (endParts.dayOfWeek !== startParts.dayOfWeek) return false;

  const startMinutes = startParts.hour * 60 + startParts.minute;
  const endMinutes = endParts.hour * 60 + endParts.minute;

  return availability.some(
    (slot) =>
      slot.dayOfWeek === startParts.dayOfWeek &&
      slot.startHour * 60 <= startMinutes &&
      slot.endHour * 60 >= endMinutes,
  );
}

/** How many individual clashes to spell out before summarising the rest. */
const MAX_LISTED_CONFLICTS = 8;

async function validateSlots(
  requirement: RequirementContext,
  dates: Date[],
  durationMinutes: number,
  excludeBookingId?: string,
): Promise<string[]> {
  const mentor = requirement.assignedMentor!;
  const conflicts: string[] = [];
  const outOfHours: Date[] = [];
  const now = Date.now();

  if (dates.length === 0) {
    throw new SchedulingValidationError("No classes fall on the selected days in that period.");
  }
  if (dates.length > MAX_SERIES_LENGTH) {
    throw new SchedulingValidationError(`A timetable can hold at most ${MAX_SERIES_LENGTH} classes.`);
  }

  // A daily series at a fixed time can only collide with itself if a class is
  // longer than a day, which the duration cap rules out — but keep the check
  // cheap and explicit rather than relying on that.
  for (let i = 1; i < dates.length; i += 1) {
    if (overlaps(dates[i - 1], durationMinutes, dates[i], durationMinutes)) {
      throw new SchedulingValidationError("The classes in this series overlap each other.");
    }
  }

  const past = dates.find((date) => date.getTime() <= now);
  if (past) throw new SchedulingValidationError(`${formatClassTime(past)} is in the past.`);

  const existing = await findActiveBookingsInRange({
    mentorId: mentor.id,
    studentId: requirement.student.id,
    from: dates[0],
    to: endOf(dates[dates.length - 1], durationMinutes),
    excludeBookingId,
  });

  for (const date of dates) {
    for (const booking of existing) {
      if (!overlaps(date, durationMinutes, booking.scheduledAt, booking.durationMinutes)) continue;
      const who = booking.who === "teacher" ? mentor.user.name : requirement.student.user.name;
      conflicts.push(
        booking.counterpart.startsWith("marked ")
          ? `${formatClassTime(date)} — ${who} ${booking.counterpart} from ${formatClassTime(booking.scheduledAt)}.`
          : `${formatClassTime(date)} — ${who} already has ${booking.counterpart} at ${formatClassTime(booking.scheduledAt)}.`,
      );
    }
    if (!isWithinAvailability(mentor.availability, date, durationMinutes)) outOfHours.push(date);
  }

  if (conflicts.length > 0) {
    const listed = conflicts.slice(0, MAX_LISTED_CONFLICTS);
    const more = conflicts.length - listed.length;
    throw new SchedulingConflictError(
      `${conflicts.length === 1 ? "That time doesn't work" : `${conflicts.length} classes clash`}:\n${listed.join("\n")}${
        more > 0 ? `\n…and ${more} more.` : ""
      }`,
    );
  }

  // One line for a series, not sixty.
  if (outOfHours.length === 0) return [];
  if (outOfHours.length === 1) {
    return [
      `${formatClassTime(outOfHours[0])} falls outside ${mentor.user.name}'s declared availability (${timeZoneLabel()}).`,
    ];
  }
  return [
    `${outOfHours.length} of ${dates.length} classes fall outside ${mentor.user.name}'s declared availability (${timeZoneLabel()}).`,
  ];
}

// ---------------------------------------------------------------------------
// Schedule
// ---------------------------------------------------------------------------

/**
 * Schedules one class, or a whole timetable: the same time on every selected
 * weekday for the chosen period (see lib/classes/recurrence.ts).
 *
 * The series is all-or-nothing — every date is validated, then every booking
 * is written in a single INSERT — and it announces itself once, as a
 * timetable, rather than emailing everyone once per class.
 */
export async function scheduleClasses(actor: { id: string }, input: ScheduleInput): Promise<ScheduleResult> {
  const requirement = await loadRequirement(input.requirementId);
  const dates = buildSeriesDates({
    start: input.scheduledAt,
    period: input.period,
    daysOfWeek: input.daysOfWeek,
    timeZone: PLATFORM_TIMEZONE,
  });

  // Validate the slots before the balance: "those times clash" is the more
  // useful message when both are wrong, and it costs no package lookup.
  const slotWarnings = await validateSlots(requirement, dates, input.durationMinutes);
  const coverage = await resolveCoverage({
    studentProfileId: requirement.student.id,
    subjectId: requirement.subject.id,
    classCount: dates.length,
    lastClassAt: dates[dates.length - 1],
    studentName: requirement.student.user.name,
  });

  const mentor = requirement.assignedMentor!;
  const gradeLabel = requirement.gradeLabel ?? requirement.student.grade ?? null;
  const seriesId = dates.length > 1 ? randomUUID() : null;
  const plannedTopic = input.plannedTopic || null;

  const created = await prisma.booking.createManyAndReturn({
    data: dates.map((date) => ({
      studentId: requirement.student.id,
      mentorId: mentor.id,
      subjectId: requirement.subject.id,
      requirementId: requirement.id,
      // Drawn from the package the ledger picked, so the balance is a
      // function of the bookings rather than a counter to keep in step.
      studentPackageId: coverage.studentPackageId,
      seriesId,
      plannedTopic,
      ...(plannedTopic ? { topicAssignedById: actor.id, topicAssignedAt: new Date() } : {}),
      gradeLabel,
      scheduledAt: date,
      durationMinutes: input.durationMinutes,
      status: "CONFIRMED" as const,
      studentNotes: input.note,
      scheduledById: actor.id,
    })),
    select: { id: true, scheduledAt: true, durationMinutes: true, plannedTopic: true },
  });
  created.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());

  // One audit row per class, in one INSERT: each class stays individually
  // traceable without 60 round trips.
  await recordAuditLogs(
    created.map((booking) => ({
      actorId: actor.id,
      action: AUDIT_ACTIONS.CLASS_SCHEDULED,
      resourceType: "Booking",
      resourceId: booking.id,
      metadata: {
        studentProfileId: requirement.student.id,
        mentorProfileId: mentor.id,
        requirementId: requirement.id,
        studentPackageId: coverage.studentPackageId,
        scheduledAt: booking.scheduledAt.toISOString(),
        seriesId,
        seriesSize: created.length,
        period: input.period,
        daysOfWeek: input.daysOfWeek,
        packageCovered: coverage.covered,
      },
    })),
  );

  if (created.length === 1) {
    await announceClass(requirement, created[0], "scheduled");
  } else {
    await announceTimetable(requirement, created, input.period);
  }

  // Consumption changed, so EXHAUSTED is recomputed rather than inferred later.
  if (coverage.studentPackageId) await refreshPackageStatus(coverage.studentPackageId);

  return {
    classes: created.map((booking) => ({
      id: booking.id,
      scheduledAt: booking.scheduledAt.toISOString(),
      durationMinutes: booking.durationMinutes,
    })),
    seriesId,
    warnings: [...slotWarnings, ...coverage.warnings],
  };
}

// ---------------------------------------------------------------------------
// Planned topics
// ---------------------------------------------------------------------------

/**
 * Sets or clears what a class will cover. The assigned teacher may do it for
 * their own classes; anyone with `classes.schedule` (counsellors, admins) may
 * do it for any class. Students cannot. A cancelled or superseded class keeps
 * whatever topic it had, as history.
 */
export async function setClassTopic(
  actor: Pick<User, "id" | "role">,
  bookingId: string,
  input: { plannedTopic: string | null; topicId?: string | null },
) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, status: true, subjectId: true, mentor: { select: { userId: true } } },
  });
  if (!booking) throw new ForbiddenError("Class not found");

  const isAssignedTeacher = booking.mentor.userId === actor.id;
  if (!isAssignedTeacher && !(await userHasPermission(actor, "classes.schedule"))) {
    // Same message as "doesn't exist", so this never confirms someone else's class.
    throw new ForbiddenError("Class not found");
  }
  if (booking.status === "CANCELLED" || booking.status === "RESCHEDULED") {
    throw new SchedulingValidationError(`This class is ${booking.status.toLowerCase()}; its topic can't be changed.`);
  }

  let plannedTopic = input.plannedTopic?.trim() || null;
  let topicId: string | null = null;

  if (input.topicId) {
    const topic = await prisma.topic.findUnique({
      where: { id: input.topicId },
      select: { id: true, name: true, chapter: { select: { subjectId: true } } },
    });
    if (!topic) throw new SchedulingValidationError("That topic no longer exists.");
    if (topic.chapter.subjectId !== booking.subjectId) {
      throw new SchedulingValidationError("That topic belongs to a different subject.");
    }
    topicId = topic.id;
    // Free text stays the displayed title; fall back to the catalog name.
    plannedTopic = plannedTopic ?? topic.name;
  }

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      plannedTopic,
      topicId,
      topicAssignedById: plannedTopic ? actor.id : null,
      topicAssignedAt: plannedTopic ? new Date() : null,
    },
    select: { id: true, plannedTopic: true, topicId: true },
  });

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.CLASS_TOPIC_SET,
    resourceType: "Booking",
    resourceId: bookingId,
    metadata: { plannedTopic, topicId, byAssignedTeacher: isAssignedTeacher },
  });

  return updated;
}

// ---------------------------------------------------------------------------
// Reschedule / cancel
// ---------------------------------------------------------------------------

async function loadSchedulableBooking(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      scheduledAt: true,
      durationMinutes: true,
      status: true,
      gradeLabel: true,
      studentNotes: true,
      requirementId: true,
      studentPackageId: true,
      meetingTokenVersion: true,
      studentId: true,
      mentorId: true,
      subjectId: true,
      seriesId: true,
      plannedTopic: true,
      topicId: true,
      topicAssignedById: true,
      topicAssignedAt: true,
    },
  });
  if (!booking) throw new ForbiddenError("Class not found");
  if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") {
    throw new SchedulingValidationError(`This class is ${booking.status.toLowerCase()} and can no longer be changed.`);
  }
  return booking;
}

/**
 * Moves a class. The original row is marked RESCHEDULED and kept, linked to
 * its replacement, so the history survives and any reminder queued against
 * the old instant can be cancelled rather than silently retargeted (Phase 7).
 * The replacement's meetingTokenVersion is bumped, which is what kills a
 * forwarded join link from the old slot once Phase 6 enforces it.
 */
export async function rescheduleClass(
  actor: { id: string },
  bookingId: string,
  input: { scheduledAt: Date; durationMinutes?: number; reason?: string },
): Promise<ScheduleResult> {
  const existing = await loadSchedulableBooking(bookingId);
  if (!existing.requirementId) {
    throw new SchedulingValidationError(
      "This class predates counsellor-led scheduling and isn't linked to a subject enrollment. Cancel it and schedule a replacement instead.",
    );
  }

  const requirement = await loadRequirement(existing.requirementId);
  const durationMinutes = input.durationMinutes ?? existing.durationMinutes;
  const warnings = await validateSlots(requirement, [input.scheduledAt], durationMinutes, existing.id);

  const previousWhen = formatClassTime(existing.scheduledAt);

  const replacement = await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: existing.id },
      data: {
        status: "RESCHEDULED",
        rescheduledAt: new Date(),
        rescheduleReason: input.reason,
        meetingTokenVersion: { increment: 1 },
      },
    });

    return tx.booking.create({
      data: {
        studentId: existing.studentId,
        mentorId: existing.mentorId,
        subjectId: existing.subjectId,
        requirementId: existing.requirementId,
        // Inherited, not re-resolved: the original moves to RESCHEDULED (so it
        // stops counting) and the replacement counts in its place, which is
        // exactly one class consumed either way.
        studentPackageId: existing.studentPackageId,
        // A moved class is still the same lesson: it stays in its timetable
        // and keeps the topic the teacher planned for it.
        seriesId: existing.seriesId,
        plannedTopic: existing.plannedTopic,
        topicId: existing.topicId,
        topicAssignedById: existing.topicAssignedById,
        topicAssignedAt: existing.topicAssignedAt,
        gradeLabel: existing.gradeLabel,
        scheduledAt: input.scheduledAt,
        durationMinutes,
        status: "CONFIRMED",
        studentNotes: existing.studentNotes,
        scheduledById: actor.id,
        rescheduledFromId: existing.id,
        meetingTokenVersion: existing.meetingTokenVersion + 1,
      },
      select: { id: true, scheduledAt: true, durationMinutes: true },
    });
  });

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.CLASS_RESCHEDULED,
    resourceType: "Booking",
    resourceId: existing.id,
    metadata: {
      replacementBookingId: replacement.id,
      from: existing.scheduledAt.toISOString(),
      to: replacement.scheduledAt.toISOString(),
      reason: input.reason ?? null,
    },
  });

  await announceClass(requirement, replacement, "rescheduled", { previousWhen, reason: input.reason });

  // The old slot's room must not stay open: close it so a token minted for
  // the previous time can't be used to sit in an empty room.
  await closeClassRoom(existing.id);

  return {
    classes: [
      {
        id: replacement.id,
        scheduledAt: replacement.scheduledAt.toISOString(),
        durationMinutes: replacement.durationMinutes,
      },
    ],
    seriesId: existing.seriesId,
    warnings,
  };
}

export async function cancelClass(
  actor: { id: string },
  bookingId: string,
  reason: string,
): Promise<{ id: string; status: string }> {
  const existing = await loadSchedulableBooking(bookingId);

  const updated = await prisma.booking.update({
    where: { id: existing.id },
    data: {
      status: "CANCELLED",
      cancelledById: actor.id,
      cancelReason: reason,
      // Kills any join link already minted for this class.
      meetingTokenVersion: { increment: 1 },
    },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      gradeLabel: true,
      subject: { select: { name: true } },
      mentor: { select: { user: { select: { id: true, name: true, email: true } } } },
      student: {
        select: {
          user: { select: { id: true, name: true, email: true } },
          parentLinks: {
            where: { status: "APPROVED" },
            select: { parent: { select: { user: { select: { id: true, name: true, email: true } } } } },
          },
        },
      },
    },
  });

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.CLASS_CANCELLED,
    resourceType: "Booking",
    resourceId: existing.id,
    metadata: {
      scheduledAt: existing.scheduledAt.toISOString(),
      reason,
      studentPackageId: existing.studentPackageId,
    },
  });

  // A cancelled class returns its entitlement, so the package may come back
  // from EXHAUSTED. No charge is reversed — nothing was deducted in money.
  if (existing.studentPackageId) await refreshPackageStatus(existing.studentPackageId);
  await closeClassRoom(existing.id);

  const when = formatClassTime(updated.scheduledAt);
  const facts = {
    studentName: updated.student.user.name,
    subjectName: updated.subject.name,
    teacherName: updated.mentor.user.name,
    when,
    reason,
  };
  const mail = classCancelledEmail(facts);

  const recipients = [
    updated.student.user,
    updated.mentor.user,
    ...updated.student.parentLinks.map((link) => link.parent.user),
  ];
  for (const recipient of recipients) {
    await sendEmail({ to: recipient.email, subject: mail.subject, html: mail.html });
    await createNotification({
      userId: recipient.id,
      type: "CLASS_CANCELLED",
      title: `Class cancelled: ${updated.subject.name}`,
      body: `Was ${when}. ${reason}`,
      linkUrl: recipient.id === updated.mentor.user.id ? "/mentor/sessions" : "/student/sessions",
    });
  }

  return { id: updated.id, status: updated.status };
}

/**
 * Ends the LiveKit room for a class that was cancelled or moved, disconnecting
 * anyone still in it. Best-effort: the join-window check in the video-token
 * route is the real gate (nobody can mint a token for a non-active class);
 * this just stops an already-issued token being used to sit in the old room.
 */
async function closeClassRoom(bookingId: string) {
  if (!process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET || !process.env.NEXT_PUBLIC_LIVEKIT_URL) return;
  try {
    const { getRoomServiceClient, roomNameForBooking } = await import("@/lib/video/livekit");
    await getRoomServiceClient().deleteRoom(roomNameForBooking(bookingId));
  } catch {
    // The room usually doesn't exist yet (nobody has joined) — that's fine.
  }
}

// ---------------------------------------------------------------------------
// Announcements — always after the write, never fatal
// ---------------------------------------------------------------------------

/**
 * One timetable email per recipient for a whole series, instead of one email
 * per class. In-app, one notification each. Each recipient reads times on
 * their own clock where they have one.
 */
async function announceTimetable(
  requirement: RequirementContext,
  classes: { id: string; scheduledAt: Date; durationMinutes: number; plannedTopic: string | null }[],
  period: SchedulePeriod,
) {
  const mentor = requirement.assignedMentor!;
  const student = requirement.student;
  const periodLabel = SCHEDULE_PERIOD_LABELS[period];

  const recipients: { user: { id: string; name: string; email: string }; timezone?: string; isTeacher: boolean }[] = [
    { user: student.user, timezone: student.user.timezone, isTeacher: false },
    { user: mentor.user, timezone: mentor.user.timezone, isTeacher: true },
    ...student.parentLinks.map((link) => ({ user: link.parent.user, timezone: undefined, isTeacher: false })),
  ];

  const first = classes[0].scheduledAt;
  const last = classes[classes.length - 1].scheduledAt;

  for (const recipient of recipients) {
    const zone = recipient.timezone && recipient.timezone !== "UTC" ? recipient.timezone : PLATFORM_TIMEZONE;
    const mail = classTimetableEmail({
      recipientName: recipient.user.name,
      forTeacher: recipient.isTeacher,
      studentName: student.user.name,
      subjectName: requirement.subject.name,
      teacherName: mentor.user.name,
      periodLabel,
      durationMinutes: classes[0].durationMinutes,
      timeZoneLabel: timeZoneLabel(zone),
      classes: classes.map((entry) => ({
        when: formatClassTime(entry.scheduledAt, zone),
        topic: entry.plannedTopic,
      })),
      dashboardUrl: appUrl(recipient.isTeacher ? "/mentor/timetable" : "/student/timetable"),
    });
    await sendEmail({ to: recipient.user.email, subject: mail.subject, html: mail.html });
    await createNotification({
      userId: recipient.user.id,
      type: "CLASS_SCHEDULED",
      title: `Timetable set: ${classes.length} ${requirement.subject.name} classes`,
      body: `${formatClassTime(first, zone)} to ${formatClassTime(last, zone)}`,
      linkUrl: recipient.isTeacher ? "/mentor/timetable" : "/student/timetable",
    });
  }
}

async function announceClass(
  requirement: RequirementContext,
  booking: { id: string; scheduledAt: Date; durationMinutes: number },
  kind: "scheduled" | "rescheduled",
  extra?: { previousWhen?: string; reason?: string },
) {
  const mentor = requirement.assignedMentor!;
  const student = requirement.student;
  const joinUrl = appUrl(`/session/${booking.id}/room`);
  const gradeLabel = requirement.gradeLabel ?? student.grade ?? null;

  // Each recipient reads the time on their own clock where they have one, so
  // a teacher abroad isn't quietly shown the business timezone.
  const forEach: { user: { id: string; name: string; email: string }; timezone?: string; isTeacher: boolean }[] = [
    { user: student.user, timezone: student.user.timezone, isTeacher: false },
    { user: mentor.user, timezone: mentor.user.timezone, isTeacher: true },
    ...student.parentLinks.map((link) => ({ user: link.parent.user, timezone: undefined, isTeacher: false })),
  ];

  for (const recipient of forEach) {
    const zone = recipient.timezone && recipient.timezone !== "UTC" ? recipient.timezone : PLATFORM_TIMEZONE;
    const when = `${formatClassTime(booking.scheduledAt, zone)} (${timeZoneLabel(zone)})`;

    const facts = {
      studentName: student.user.name,
      subjectName: requirement.subject.name,
      teacherName: mentor.user.name,
      when,
      durationMinutes: booking.durationMinutes,
      gradeLabel,
      joinUrl,
      forTeacher: recipient.isTeacher,
    };

    const mail =
      kind === "scheduled"
        ? classScheduledEmail(facts)
        : classRescheduledEmail({
            ...facts,
            previousWhen: extra?.previousWhen ?? "",
            reason: extra?.reason,
          });

    await sendEmail({ to: recipient.user.email, subject: mail.subject, html: mail.html });
    await createNotification({
      userId: recipient.user.id,
      type: kind === "scheduled" ? "CLASS_SCHEDULED" : "CLASS_RESCHEDULED",
      title:
        kind === "scheduled"
          ? `Class scheduled: ${requirement.subject.name}`
          : `Class moved: ${requirement.subject.name}`,
      body: when,
      linkUrl: recipient.isTeacher ? "/mentor/sessions" : "/student/sessions",
    });
  }
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

export type CalendarFilters = {
  from: Date;
  to: Date;
  studentId?: string;
  mentorId?: string;
  subjectId?: string;
  status?: string;
};

/** Classes in a window, with everything the calendar cell and drawer render. */
export async function listCalendarClasses(filters: CalendarFilters) {
  const where: Prisma.BookingWhereInput = {
    scheduledAt: { gte: filters.from, lt: filters.to },
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.mentorId ? { mentorId: filters.mentorId } : {}),
    ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
    ...(filters.status
      ? { status: filters.status as Prisma.EnumBookingStatusFilter["equals"] }
      : // A rescheduled row is history: its replacement is the real class, so
        // it would otherwise show as a ghost in the same window.
        { status: { not: "RESCHEDULED" } }),
  };

  const bookings = await prisma.booking.findMany({
    where,
    select: {
      id: true,
      scheduledAt: true,
      durationMinutes: true,
      status: true,
      gradeLabel: true,
      cancelReason: true,
      rescheduleReason: true,
      actualStartedAt: true,
      actualEndedAt: true,
      mentorRating: true,
      subject: { select: { id: true, name: true } },
      student: { select: { id: true, user: { select: { name: true } } } },
      mentor: { select: { id: true, user: { select: { name: true } } } },
      scheduledBy: { select: { name: true } },
      requirement: { select: { id: true } },
      studentPackage: { select: { id: true, name: true, status: true } },
      seriesId: true,
      plannedTopic: true,
      report: { select: { id: true, attendance: true } },
      _count: { select: { attendance: true, notes: true, homework: true } },
    },
    orderBy: { scheduledAt: "asc" },
    // A month view of a busy school is bounded; this stops a hand-made range
    // of several years from trying to stream the whole table.
    take: 1000,
  });

  return bookings.map((booking) => ({
    id: booking.id,
    scheduledAt: booking.scheduledAt.toISOString(),
    durationMinutes: booking.durationMinutes,
    status: booking.status,
    gradeLabel: booking.gradeLabel,
    cancelReason: booking.cancelReason,
    rescheduleReason: booking.rescheduleReason,
    attended: booking._count.attendance > 0,
    noteCount: booking._count.notes,
    startedAt: booking.actualStartedAt ? booking.actualStartedAt.toISOString() : null,
    endedAt: booking.actualEndedAt ? booking.actualEndedAt.toISOString() : null,
    mentorRating: booking.mentorRating,
    subject: booking.subject,
    studentId: booking.student.id,
    studentName: booking.student.user.name,
    mentorId: booking.mentor.id,
    mentorName: booking.mentor.user.name,
    scheduledByName: booking.scheduledBy?.name ?? null,
    requirementId: booking.requirement?.id ?? null,
    packageId: booking.studentPackage?.id ?? null,
    packageName: booking.studentPackage?.name ?? null,
    // "UNCOVERED" is an honest state, not an error: classes that predate
    // advance payment, and students with no package yet, legitimately have no
    // package behind them.
    packageStatus: booking.studentPackage?.status ?? "UNCOVERED",
    seriesId: booking.seriesId,
    plannedTopic: booking.plannedTopic,
    reportFiled: Boolean(booking.report),
    reportedAttendance: booking.report?.attendance ?? null,
    homeworkCount: booking._count.homework,
  }));
}

export type CalendarClass = Awaited<ReturnType<typeof listCalendarClasses>>[number];
