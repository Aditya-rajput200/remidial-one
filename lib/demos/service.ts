import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification } from "@/lib/notifications/create";
import { deliverLoggedEmail } from "@/lib/email/deliver";
import { demoCancelledEmail, demoScheduledEmail } from "@/lib/email/templates";
import { PLATFORM_TIMEZONE, formatClassTime, timeZoneLabel, zonedParts } from "@/lib/time/platform";
import { applyStage } from "@/lib/leads/service";
import { LeadConflictError, LeadNotFoundError, LeadValidationError } from "@/lib/leads/errors";
import { classLabel } from "@/lib/matching/classes";

/**
 * Demo classes for leads. A demo holds the teacher's time exactly like a
 * class: the conflict check below covers active classes, other scheduled
 * demos and date-specific leave, and the partial unique index on
 * (mentorId, scheduledAt) WHERE status = 'SCHEDULED' catches the exact-instant
 * race between two counsellors. Emails go out only after the row is saved,
 * through the delivery log so a failed send can be retried.
 */

type Actor = { id: string };

export type DemoInput = {
  mentorId: string;
  subjectId: string;
  gradeLabel?: string | null;
  scheduledAt: Date;
  durationMinutes: number;
  mode?: string;
  meetingUrl?: string | null;
  instructions?: string | null;
  /** The counsellor confirmed with the teacher that a time outside their declared hours is fine. */
  allowOutsideHours?: boolean;
  /** The paid demo booking this demo fulfils (lib/demo-bookings). */
  demoBookingId?: string | null;
};

const ASSIGNABLE = ["ACTIVE", "VERIFIED"] as const;

async function teacherConflicts(mentorId: string, start: Date, minutes: number, excludeDemoId?: string) {
  const end = new Date(start.getTime() + minutes * 60_000);
  return prisma.$queryRaw<{ kind: string; at: Date; label: string }[]>`
    SELECT 'class' AS "kind", b."scheduledAt" AS "at", s."name" AS "label"
      FROM "Booking" b JOIN "Subject" s ON s."id" = b."subjectId"
     WHERE b."mentorId" = ${mentorId}
       AND b."status" IN ('PENDING', 'CONFIRMED')
       AND b."scheduledAt" < ${end}
       AND (b."scheduledAt" + (b."durationMinutes" * INTERVAL '1 minute')) > ${start}
    UNION ALL
    SELECT 'demo', d."scheduledAt", s."name"
      FROM "DemoClass" d JOIN "Subject" s ON s."id" = d."subjectId"
     WHERE d."mentorId" = ${mentorId}
       AND d."status" = 'SCHEDULED'
       AND (${excludeDemoId ?? null}::text IS NULL OR d."id" <> ${excludeDemoId ?? null}::text)
       AND d."scheduledAt" < ${end}
       AND (d."scheduledAt" + (d."durationMinutes" * INTERVAL '1 minute')) > ${start}
    UNION ALL
    SELECT 'leave', u."startsAt", COALESCE(u."reason", 'unavailable')
      FROM "MentorUnavailability" u
     WHERE u."mentorId" = ${mentorId} AND u."startsAt" < ${end} AND u."endsAt" > ${start}`;
}

async function validateTeacherSlot(input: DemoInput, excludeDemoId?: string): Promise<string[]> {
  const warnings: string[] = [];
  if (input.scheduledAt.getTime() <= Date.now()) throw new LeadValidationError("That time is in the past.");

  const mentor = await prisma.mentorProfile.findUnique({
    where: { id: input.mentorId },
    select: {
      status: true,
      user: { select: { name: true } },
      subjects: { select: { id: true } },
      availability: { select: { dayOfWeek: true, startHour: true, endHour: true } },
    },
  });
  if (!mentor || !(ASSIGNABLE as readonly string[]).includes(mentor.status)) {
    throw new LeadValidationError("Only onboarded, active teachers can take demo classes.");
  }
  if (!mentor.subjects.some((s) => s.id === input.subjectId)) {
    warnings.push(`${mentor.user.name} doesn't list this subject on their profile.`);
  }

  const clashes = await teacherConflicts(input.mentorId, input.scheduledAt, input.durationMinutes, excludeDemoId);
  if (clashes.length > 0) {
    const c = clashes[0];
    throw new LeadConflictError(
      c.kind === "leave"
        ? `${mentor.user.name} is unavailable then (${c.label}).`
        : `${mentor.user.name} already has a ${c.label} ${c.kind} at ${formatClassTime(c.at)}. Pick another slot.`,
    );
  }

  if (mentor.availability.length === 0) {
    warnings.push(`${mentor.user.name} hasn't declared weekly availability — confirm the time with them.`);
  } else {
    const p = zonedParts(input.scheduledAt);
    const startMin = p.hour * 60 + p.minute;
    const inside = mentor.availability.some(
      (w) => w.dayOfWeek === p.dayOfWeek && w.startHour * 60 <= startMin && w.endHour * 60 >= startMin + input.durationMinutes,
    );
    if (!inside && !input.allowOutsideHours) {
      throw new LeadConflictError(
        `That time is outside ${mentor.user.name}'s declared availability (${timeZoneLabel()}). Choose a highlighted slot, or confirm with the teacher and book anyway.`,
      );
    }
    if (!inside) warnings.push("Booked outside the teacher's declared hours (confirmed by the counsellor).");
  }
  return warnings;
}

function isUniqueViolation(error: unknown) {
  return (error as { code?: string }).code === "P2002";
}

// ---------------------------------------------------------------------------

export async function bookDemo(actor: Actor, leadId: string, input: DemoInput) {
  const lead = await prisma.counsellingRequest.findUnique({
    where: { id: leadId },
    select: { id: true, convertedStudentId: true, archivedAt: true },
  });
  if (!lead) throw new LeadNotFoundError();
  if (lead.archivedAt) throw new LeadValidationError("This lead is archived or was transferred.");
  if (lead.convertedStudentId) {
    throw new LeadValidationError("This lead is already a student — schedule a regular class instead.");
  }

  const warnings = await validateTeacherSlot(input);

  let demoId: string;
  try {
    demoId = await prisma.$transaction(async (tx) => {
      const demo = await tx.demoClass.create({
        data: {
          leadId,
          mentorId: input.mentorId,
          subjectId: input.subjectId,
          gradeLabel: input.gradeLabel ?? null,
          scheduledAt: input.scheduledAt,
          durationMinutes: input.durationMinutes,
          mode: input.mode ?? "ONLINE",
          meetingUrl: input.meetingUrl ?? null,
          instructions: input.instructions ?? null,
          bookedById: actor.id,
        },
        select: { id: true },
      });
      if (input.demoBookingId) {
        // Only a confirmed (paid or included) booking that isn't scheduled yet.
        const linked = await tx.demoBooking.updateMany({
          where: { id: input.demoBookingId, leadId, status: "AWAITING_COUNSELLOR", demoClassId: null },
          data: { demoClassId: demo.id, status: "SCHEDULED" },
        });
        if (linked.count === 0) {
          throw new LeadValidationError("That demo booking isn't waiting to be scheduled (unpaid, cancelled or already scheduled).");
        }
      }
      await applyStage(tx, leadId, "DEMO_BOOKED", { actorId: actor.id, automatic: true, reason: "Demo booked" });
      return demo.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new LeadConflictError("That teacher was just booked at this exact time. Pick another slot.");
    throw error;
  }

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.DEMO_BOOKED,
    resourceType: "DemoClass",
    resourceId: demoId,
    metadata: { leadId, mentorId: input.mentorId, scheduledAt: input.scheduledAt.toISOString(), warnings },
  });
  const emails = await sendDemoEmails(demoId, "scheduled");
  return { demoId, warnings, emails };
}

export async function rescheduleDemo(
  actor: Actor,
  demoId: string,
  input: Partial<DemoInput> & { scheduledAt: Date; reason?: string },
) {
  const old = await prisma.demoClass.findUnique({ where: { id: demoId } });
  if (!old) throw new LeadNotFoundError("Demo not found");
  if (old.status !== "SCHEDULED") throw new LeadValidationError("Only a scheduled demo can be moved.");

  const next: DemoInput = {
    mentorId: input.mentorId ?? old.mentorId,
    subjectId: input.subjectId ?? old.subjectId,
    gradeLabel: input.gradeLabel ?? old.gradeLabel,
    scheduledAt: input.scheduledAt,
    durationMinutes: input.durationMinutes ?? old.durationMinutes,
    mode: input.mode ?? old.mode,
    meetingUrl: input.meetingUrl !== undefined ? input.meetingUrl : old.meetingUrl,
    instructions: input.instructions !== undefined ? input.instructions : old.instructions,
    allowOutsideHours: input.allowOutsideHours,
  };
  const warnings = await validateTeacherSlot(next, demoId);

  let newId: string;
  try {
    newId = await prisma.$transaction(async (tx) => {
      // Guard against a concurrent cancel/complete between read and write.
      const moved = await tx.demoClass.updateMany({
        where: { id: demoId, status: "SCHEDULED" },
        data: { status: "RESCHEDULED", cancelReason: input.reason ?? null },
      });
      if (moved.count === 0) throw new LeadValidationError("This demo changed while you were editing it. Reload and try again.");
      const created = await tx.demoClass.create({
        data: {
          leadId: old.leadId,
          mentorId: next.mentorId,
          subjectId: next.subjectId,
          gradeLabel: next.gradeLabel,
          scheduledAt: next.scheduledAt,
          durationMinutes: next.durationMinutes,
          mode: next.mode ?? "ONLINE",
          meetingUrl: next.meetingUrl,
          instructions: next.instructions,
          bookedById: actor.id,
          rescheduledFromId: demoId,
        },
        select: { id: true },
      });
      // A paid booking follows its demo to the new slot.
      await tx.demoBooking.updateMany({ where: { demoClassId: demoId }, data: { demoClassId: created.id } });
      return created.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new LeadConflictError("That teacher was just booked at this exact time. Pick another slot.");
    throw error;
  }

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.DEMO_RESCHEDULED,
    resourceType: "DemoClass",
    resourceId: newId,
    metadata: { from: demoId, previousAt: old.scheduledAt.toISOString(), scheduledAt: next.scheduledAt.toISOString(), reason: input.reason },
  });
  // A different teacher: the original one is told it's off their calendar.
  if (next.mentorId !== old.mentorId) await sendDemoEmails(demoId, "cancelled", { teacherOnly: true, reason: "Reassigned to another teacher" });
  const emails = await sendDemoEmails(newId, "scheduled", { previousAt: old.scheduledAt });
  return { demoId: newId, warnings, emails };
}

export async function cancelDemo(actor: Actor, demoId: string, reason: string) {
  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.demoClass.updateMany({
      where: { id: demoId, status: "SCHEDULED" },
      data: { status: "CANCELLED", cancelReason: reason },
    });
    // A paid booking isn't lost with its slot: it goes back to the queue to
    // be scheduled again (cancel the booking itself to give it up).
    if (res.count > 0) {
      await tx.demoBooking.updateMany({
        where: { demoClassId: demoId, status: "SCHEDULED" },
        data: { demoClassId: null, status: "AWAITING_COUNSELLOR" },
      });
    }
    return res;
  });
  if (updated.count === 0) throw new LeadValidationError("Only a scheduled demo can be cancelled.");
  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.DEMO_CANCELLED,
    resourceType: "DemoClass",
    resourceId: demoId,
    metadata: { reason },
  });
  return { emails: await sendDemoEmails(demoId, "cancelled", { reason }) };
}

/**
 * Marks a demo as held (or a no-show). Only once its start time has passed —
 * a booked demo is never "completed" in advance (the brief's status rules).
 * Completion moves the lead to Demo completed; a no-show leaves the stage.
 */
export async function completeDemo(
  actor: Actor,
  demoId: string,
  input: {
    outcome: "COMPLETED" | "NO_SHOW";
    counselorFeedback?: string | null;
    familyFeedback?: string | null;
    familyRating?: number | null;
    nextAction?: string | null;
  },
) {
  const demo = await prisma.demoClass.findUnique({ where: { id: demoId }, select: { status: true, scheduledAt: true, leadId: true } });
  if (!demo) throw new LeadNotFoundError("Demo not found");
  if (demo.status !== "SCHEDULED") throw new LeadValidationError("This demo isn't scheduled any more.");
  if (demo.scheduledAt.getTime() > Date.now()) {
    throw new LeadValidationError("A demo can only be marked once its start time has passed.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.demoClass.update({
      where: { id: demoId },
      data: {
        status: input.outcome,
        completedAt: input.outcome === "COMPLETED" ? new Date() : null,
        counselorFeedback: input.counselorFeedback ?? undefined,
        familyFeedback: input.familyFeedback ?? undefined,
        familyRating: input.familyRating ?? undefined,
        nextAction: input.nextAction ?? undefined,
      },
    });
    await tx.demoBooking.updateMany({ where: { demoClassId: demoId }, data: { status: input.outcome } });
    if (input.outcome === "COMPLETED") {
      await applyStage(tx, demo.leadId, "DEMO_COMPLETED", { actorId: actor.id, automatic: true, reason: "Demo completed" });
    }
  });

  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.DEMO_COMPLETED,
    resourceType: "DemoClass",
    resourceId: demoId,
    metadata: { outcome: input.outcome },
  });
}

/** Counsellor-side feedback (theirs and the family's), editable after the demo. */
export async function recordDemoFeedback(
  actor: Actor,
  demoId: string,
  input: { counselorFeedback?: string | null; familyFeedback?: string | null; familyRating?: number | null; nextAction?: string | null },
) {
  const demo = await prisma.demoClass.findUnique({ where: { id: demoId }, select: { status: true } });
  if (!demo) throw new LeadNotFoundError("Demo not found");
  if (demo.status !== "COMPLETED" && demo.status !== "NO_SHOW") {
    throw new LeadValidationError("Feedback can be recorded once the demo has happened.");
  }
  await prisma.demoClass.update({ where: { id: demoId }, data: input });
  await recordAuditLog({
    actorId: actor.id,
    action: AUDIT_ACTIONS.DEMO_FEEDBACK_RECORDED,
    resourceType: "DemoClass",
    resourceId: demoId,
    metadata: { by: "counselor", fields: Object.keys(input) },
  });
}

/** The demo's own teacher, after the start time. */
export async function recordTeacherDemoFeedback(
  mentorUserId: string,
  demoId: string,
  input: { teacherFeedback: string; teacherRating?: number | null },
) {
  const demo = await prisma.demoClass.findUnique({
    where: { id: demoId },
    select: { scheduledAt: true, status: true, mentor: { select: { userId: true } } },
  });
  // Same 404 for "not yours" and "doesn't exist", so ids can't be probed.
  if (!demo || demo.mentor.userId !== mentorUserId) throw new LeadNotFoundError("Demo not found");
  if (demo.status === "CANCELLED" || demo.status === "RESCHEDULED") throw new LeadValidationError("This demo didn't take place.");
  if (demo.scheduledAt.getTime() > Date.now()) throw new LeadValidationError("You can add feedback once the demo has started.");
  await prisma.demoClass.update({
    where: { id: demoId },
    data: { teacherFeedback: input.teacherFeedback, teacherRating: input.teacherRating ?? null },
  });
  await recordAuditLog({
    actorId: mentorUserId,
    action: AUDIT_ACTIONS.DEMO_FEEDBACK_RECORDED,
    resourceType: "DemoClass",
    resourceId: demoId,
    metadata: { by: "teacher" },
  });
}

// ---------------------------------------------------------------------------
// Emails
// ---------------------------------------------------------------------------

async function sendDemoEmails(
  demoId: string,
  kind: "scheduled" | "cancelled",
  opts: { previousAt?: Date; reason?: string; teacherOnly?: boolean } = {},
) {
  const demo = await prisma.demoClass.findUnique({
    where: { id: demoId },
    include: {
      lead: { select: { id: true, studentName: true, parentName: true, email: true, timezone: true } },
      subject: { select: { name: true } },
      mentor: { select: { userId: true, timezone: true, user: { select: { name: true, email: true, timezone: true } } } },
    },
  });
  if (!demo) return [];

  const studentName = demo.lead.studentName || demo.lead.parentName;
  const teacherTz = demo.mentor.timezone || (demo.mentor.user.timezone !== "UTC" ? demo.mentor.user.timezone : PLATFORM_TIMEZONE);
  const familyTz = demo.lead.timezone || PLATFORM_TIMEZONE;
  const when = (tz: string, at: Date) => `${formatClassTime(at, safeTz(tz))} (${timeZoneLabel(safeTz(tz))})`;

  const base = {
    studentName,
    subjectName: demo.subject.name,
    teacherName: demo.mentor.user.name,
    durationMinutes: demo.durationMinutes,
    gradeLabel: demo.gradeLabel ? classLabel(demo.gradeLabel) : null,
    meetingUrl: demo.meetingUrl,
    instructions: demo.instructions,
  };

  const recipients: { to: string; forTeacher: boolean; tz: string }[] = [
    { to: demo.mentor.user.email, forTeacher: true, tz: teacherTz },
  ];
  if (!opts.teacherOnly && demo.lead.email) recipients.push({ to: demo.lead.email, forTeacher: false, tz: familyTz });

  const results = [];
  for (const r of recipients) {
    const tpl =
      kind === "scheduled"
        ? demoScheduledEmail({
            ...base,
            when: when(r.tz, demo.scheduledAt),
            forTeacher: r.forTeacher,
            previousWhen: opts.previousAt ? when(r.tz, opts.previousAt) : null,
          })
        : demoCancelledEmail({ ...base, when: when(r.tz, demo.scheduledAt), reason: opts.reason });
    const res = await deliverLoggedEmail({
      template: kind === "scheduled" ? "demo_scheduled" : "demo_cancelled",
      to: r.to,
      subject: tpl.subject,
      html: tpl.html,
      entityType: "DemoClass",
      entityId: demoId,
    });
    results.push({ to: r.forTeacher ? "teacher" : "family", ok: res.ok });
  }

  await createNotification({
    userId: demo.mentor.userId,
    type: kind === "scheduled" ? "DEMO_SCHEDULED" : "DEMO_UPDATED",
    title:
      kind === "scheduled"
        ? `Demo ${opts.previousAt ? "moved" : "booked"}: ${demo.subject.name} with ${studentName}`
        : `Demo cancelled: ${demo.subject.name} with ${studentName}`,
    body: when(teacherTz, demo.scheduledAt),
    linkUrl: "/mentor/demos",
  });
  if (!demo.lead.email && !opts.teacherOnly) results.push({ to: "family", ok: false, skipped: "no email on the lead" });
  return results;
}

function safeTz(tz: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return PLATFORM_TIMEZONE;
  }
}
