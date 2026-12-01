import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { LeadNotFoundError, LeadValidationError } from "@/lib/leads/errors";

/**
 * Teacher availability, kept separate from bookings (the brief §11.4):
 * weekly windows + caps say when a teacher *can* teach; bookings and demos
 * say when they *are* teaching; MentorUnavailability blocks dates. The
 * matcher and the schedulers read all three, so a cancelled class frees its
 * slot automatically — nothing here is decremented or re-reserved.
 */

type Window = { dayOfWeek: number; startHour: number; endHour: number };

function assertNoOverlap(slots: Window[]) {
  const byDay = new Map<number, Window[]>();
  for (const s of slots) byDay.set(s.dayOfWeek, [...(byDay.get(s.dayOfWeek) ?? []), s]);
  for (const list of byDay.values()) {
    list.sort((a, b) => a.startHour - b.startHour);
    for (let i = 1; i < list.length; i += 1) {
      if (list[i].startHour < list[i - 1].endHour) throw new LeadValidationError("Two availability windows overlap on the same day.");
    }
  }
}

export async function setTeacherAvailability(
  actorId: string,
  mentorId: string,
  input: {
    slots: Window[];
    timezone?: string | null;
    maxStudents?: number | null;
    maxClassesPerDay?: number | null;
    maxHoursPerWeek?: number | null;
  },
) {
  const mentor = await prisma.mentorProfile.findUnique({ where: { id: mentorId }, select: { id: true } });
  if (!mentor) throw new LeadNotFoundError("Teacher not found");
  assertNoOverlap(input.slots);

  await prisma.$transaction([
    prisma.mentorAvailability.deleteMany({ where: { mentorId } }),
    prisma.mentorAvailability.createMany({ data: input.slots.map((s) => ({ ...s, mentorId })) }),
    prisma.mentorProfile.update({
      where: { id: mentorId },
      data: {
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.maxStudents !== undefined ? { maxStudents: input.maxStudents } : {}),
        ...(input.maxClassesPerDay !== undefined ? { maxClassesPerDay: input.maxClassesPerDay } : {}),
        ...(input.maxHoursPerWeek !== undefined ? { availabilityHoursPerWeek: input.maxHoursPerWeek } : {}),
      },
    }),
  ]);

  await recordAuditLog({
    actorId,
    action: AUDIT_ACTIONS.MENTOR_AVAILABILITY_UPDATED,
    resourceType: "MentorProfile",
    resourceId: mentorId,
    metadata: {
      windows: input.slots.length,
      timezone: input.timezone,
      maxStudents: input.maxStudents,
      maxClassesPerDay: input.maxClassesPerDay,
      maxHoursPerWeek: input.maxHoursPerWeek,
    },
  });
}

export async function addUnavailability(
  actorId: string,
  mentorId: string,
  input: { startsAt: Date; endsAt: Date; reason?: string | null },
) {
  const mentor = await prisma.mentorProfile.findUnique({ where: { id: mentorId }, select: { id: true } });
  if (!mentor) throw new LeadNotFoundError("Teacher not found");
  if (input.endsAt.getTime() <= Date.now()) throw new LeadValidationError("That period is already over.");

  // Leave doesn't cancel anything by itself — it tells the counsellor what
  // must be moved. Existing classes in the window are returned as a warning.
  const clashes = await prisma.booking.count({
    where: {
      mentorId,
      status: { in: ["PENDING", "CONFIRMED"] },
      scheduledAt: { lt: input.endsAt, gte: new Date(input.startsAt.getTime() - 3 * 60 * 60 * 1000) },
    },
  });
  const demoClashes = await prisma.demoClass.count({
    where: { mentorId, status: "SCHEDULED", scheduledAt: { lt: input.endsAt, gte: input.startsAt } },
  });

  const entry = await prisma.mentorUnavailability.create({
    data: { mentorId, startsAt: input.startsAt, endsAt: input.endsAt, reason: input.reason ?? null, createdById: actorId },
    select: { id: true },
  });
  await recordAuditLog({
    actorId,
    action: AUDIT_ACTIONS.MENTOR_AVAILABILITY_UPDATED,
    resourceType: "MentorProfile",
    resourceId: mentorId,
    metadata: { unavailability: { startsAt: input.startsAt.toISOString(), endsAt: input.endsAt.toISOString() } },
  });
  const warning =
    clashes + demoClashes > 0
      ? `${clashes + demoClashes} existing class${clashes + demoClashes === 1 ? "" : "es"}/demo${clashes + demoClashes === 1 ? "" : "s"} fall in this period — reschedule them from the calendar.`
      : null;
  return { id: entry.id, warning };
}

export async function removeUnavailability(actorId: string, mentorId: string, entryId: string) {
  const removed = await prisma.mentorUnavailability.deleteMany({ where: { id: entryId, mentorId } });
  if (removed.count === 0) throw new LeadNotFoundError("Entry not found");
  await recordAuditLog({
    actorId,
    action: AUDIT_ACTIONS.MENTOR_AVAILABILITY_UPDATED,
    resourceType: "MentorProfile",
    resourceId: mentorId,
    metadata: { unavailabilityRemoved: entryId },
  });
}
