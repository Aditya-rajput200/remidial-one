import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createNotification } from "@/lib/notifications/create";
import { LeadConflictError, LeadNotFoundError, LeadValidationError } from "@/lib/leads/errors";

/**
 * Student → teacher feedback on one class. Only the class's own student, only
 * once the class is completed, and only if they actually attended: the
 * teacher's report marked them present/late, or the room log has a join from
 * them. One submission per class (ClassFeedback.bookingId is unique).
 */

async function loadForStudent(userId: string, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      studentId: true,
      mentorId: true,
      student: { select: { userId: true } },
      mentor: { select: { userId: true, user: { select: { name: true } } } },
      subject: { select: { name: true } },
      report: { select: { attendance: true } },
      attendance: { where: { user: { role: "STUDENT" } }, select: { userId: true }, take: 50 },
      feedback: { select: { id: true, teachingQuality: true, clarity: true, punctuality: true, overall: true, review: true, createdAt: true } },
    },
  });
  // Same 404 whether it doesn't exist or isn't theirs — ids can't be probed.
  if (!booking || booking.student.userId !== userId) throw new LeadNotFoundError("Class not found");
  return booking;
}

function eligibility(b: Awaited<ReturnType<typeof loadForStudent>>, userId: string): { eligible: boolean; reason: string | null } {
  if (b.feedback) return { eligible: false, reason: "You've already rated this class." };
  if (b.status !== "COMPLETED") return { eligible: false, reason: "You can rate a class once your teacher has completed it." };
  const attended =
    b.report?.attendance === "PRESENT" || b.report?.attendance === "LATE" || b.attendance.some((a) => a.userId === userId);
  if (!attended) return { eligible: false, reason: "Only classes you attended can be rated." };
  return { eligible: true, reason: null };
}

export async function getClassFeedbackState(userId: string, bookingId: string) {
  const b = await loadForStudent(userId, bookingId);
  return { ...eligibility(b, userId), feedback: b.feedback, teacherName: b.mentor.user.name };
}

export async function submitClassFeedback(
  userId: string,
  bookingId: string,
  input: { teachingQuality: number; clarity: number; punctuality: number; overall: number; review?: string | null },
) {
  const b = await loadForStudent(userId, bookingId);
  const state = eligibility(b, userId);
  if (!state.eligible) {
    if (b.feedback) throw new LeadConflictError(state.reason!);
    throw new LeadValidationError(state.reason!);
  }
  try {
    await prisma.classFeedback.create({
      data: {
        bookingId,
        studentId: b.studentId,
        mentorId: b.mentorId,
        teachingQuality: input.teachingQuality,
        clarity: input.clarity,
        punctuality: input.punctuality,
        overall: input.overall,
        review: input.review ?? null,
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") throw new LeadConflictError("You've already rated this class.");
    throw error;
  }
  await recordAuditLog({
    actorId: userId,
    action: AUDIT_ACTIONS.CLASS_FEEDBACK_SUBMITTED,
    resourceType: "Booking",
    resourceId: bookingId,
    metadata: { overall: input.overall },
  });
  await createNotification({
    userId: b.mentor.userId,
    type: "CLASS_FEEDBACK",
    title: `New feedback on your ${b.subject.name} class`,
    body: `Overall ${input.overall}/5`,
    linkUrl: "/mentor/dashboard",
  });
}
