import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Permanently deletes a student / teacher / parent / writer account AND the
 * data tied to them (admin panel → "Delete permanently").
 *
 * How it stays safe with ~70 foreign keys into User:
 *  - Most data is wired `onDelete: Cascade` (profiles, bookings, classes,
 *    whiteboards, notes, homework, attempts, payments, demos, onboarding…)
 *    and goes with the user row.
 *  - Shared content other people still use (blog posts, questions, syllabus,
 *    assessments, evaluations, activity notes on leads, verification events)
 *    is reassigned to the admin performing the delete, so nothing breaks for
 *    anyone else. Optional "who did this" links are cleared instead.
 *  - The person's own whiteboard strokes on boards that survive are deleted.
 *  - The two teacher records that block a delete (DemoClass, TeacherPayout)
 *    are removed explicitly.
 *
 * `dryRun` runs the identical transaction and rolls it back — the counts are
 * exactly what a real delete would remove, and nothing is changed.
 */

/** Accounts this tool may delete — never staff/admin accounts. */
const DELETABLE_ROLES = new Set(["STUDENT", "MENTOR", "PARENT", "WRITER"]);

export class PurgeRefusedError extends Error {}

export type PurgeSummary = {
  user: { id: string; name: string; email: string; role: string };
  removed: Record<string, number>;
  reassignedToYou: Record<string, number>;
};

class DryRunRollback extends Error {
  constructor(readonly summary: PurgeSummary) {
    super("dry run");
  }
}

export async function purgeUser(userId: string, actorId: string, opts: { dryRun: boolean }): Promise<PurgeSummary> {
  if (userId === actorId) throw new PurgeRefusedError("You can't delete your own account.");

  try {
    return await prisma.$transaction(
      async (tx) => {
        const summary = await run(tx, userId, actorId);
        if (opts.dryRun) throw new DryRunRollback(summary);
        return summary;
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (error instanceof DryRunRollback) return error.summary;
    throw error;
  }
}

async function run(tx: Prisma.TransactionClient, userId: string, actorId: string): Promise<PurgeSummary> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      studentProfile: { select: { id: true } },
      mentorProfile: { select: { id: true } },
    },
  });
  if (!user) throw new PurgeRefusedError("Account not found.");
  if (!DELETABLE_ROLES.has(user.role)) {
    throw new PurgeRefusedError(`${user.role.toLowerCase()} accounts can't be deleted here — only students, teachers, parents and writers.`);
  }

  const studentId = user.studentProfile?.id ?? null;
  const mentorId = user.mentorProfile?.id ?? null;
  const removed: Record<string, number> = {};
  const reassignedToYou: Record<string, number> = {};
  const note = (bucket: Record<string, number>, label: string, n: number) => {
    if (n > 0) bucket[label] = (bucket[label] ?? 0) + n;
  };

  // --- What cascades with the account (counted before it goes) ------------
  const bookingWhere = {
    OR: [...(studentId ? [{ studentId }] : []), ...(mentorId ? [{ mentorId }] : [])],
  };
  if (bookingWhere.OR.length) {
    note(removed, "Classes / bookings", await tx.booking.count({ where: bookingWhere }));
    note(removed, "Class notes & shared files", await tx.note.count({ where: { booking: bookingWhere } }));
    note(removed, "Whiteboards", await tx.whiteboard.count({ where: { booking: bookingWhere } }));
  }
  if (studentId) {
    note(removed, "Assessment attempts", await tx.studentAssessment.count({ where: { studentId } }));
    note(removed, "Payments", await tx.payment.count({ where: { studentPackage: { studentId } } }));
  }
  if (mentorId) {
    note(removed, "Teacher demos (onboarding)", await tx.teacherDemo.count({ where: { mentorProfileId: mentorId } }));
    // These two block a delete — remove them explicitly.
    note(removed, "Demo classes", (await tx.demoClass.deleteMany({ where: { mentorId } })).count);
    note(removed, "Teacher payouts", (await tx.teacherPayout.deleteMany({ where: { mentorId } })).count);
  }

  // --- Their own whiteboard strokes on boards that survive ----------------
  note(removed, "Whiteboard strokes", (await tx.whiteboardObject.deleteMany({ where: { createdById: userId } })).count);
  await tx.whiteboardOperation.deleteMany({ where: { actorId: userId } });

  // --- Shared content → reassigned to the admin ----------------------------
  const by = { createdById: userId };
  const to = { createdById: actorId };
  note(reassignedToYou, "Whiteboard pages", (await tx.whiteboardPage.updateMany({ where: by, data: to })).count);
  note(reassignedToYou, "Uploaded notes", (await tx.note.updateMany({ where: { uploadedById: userId }, data: { uploadedById: actorId } })).count);
  note(reassignedToYou, "AI class notes", (await tx.classNote.updateMany({ where: { generatedById: userId }, data: { generatedById: actorId } })).count);
  note(reassignedToYou, "Blog posts", (await tx.blogPost.updateMany({ where: { authorId: userId }, data: { authorId: actorId } })).count);
  note(reassignedToYou, "Chapters", (await tx.chapter.updateMany({ where: by, data: to })).count);
  note(reassignedToYou, "Topics", (await tx.topic.updateMany({ where: by, data: to })).count);
  note(reassignedToYou, "Syllabi", (await tx.syllabus.updateMany({ where: by, data: to })).count);
  note(reassignedToYou, "Questions", (await tx.question.updateMany({ where: by, data: to })).count);
  note(reassignedToYou, "Question versions", (await tx.questionVersion.updateMany({ where: by, data: to })).count);
  note(reassignedToYou, "Assessments", (await tx.assessment.updateMany({ where: by, data: to })).count);
  note(reassignedToYou, "Feedback written", (await tx.feedback.updateMany({ where: { authorId: userId }, data: { authorId: actorId } })).count);
  note(reassignedToYou, "Teacher documents", (await tx.teacherDocument.updateMany({ where: { uploadedById: userId }, data: { uploadedById: actorId } })).count);
  note(reassignedToYou, "Evaluation reviews", (await tx.evaluationRevision.updateMany({ where: { reviewerId: userId }, data: { reviewerId: actorId } })).count);
  // History / activity logs keep their entries, attributed to the admin.
  await tx.questionReviewEvent.updateMany({ where: { actorId: userId }, data: { actorId } });
  await tx.assessmentEvent.updateMany({ where: { actorId: userId }, data: { actorId } });
  await tx.counsellingRequestActivity.updateMany({ where: { authorId: userId }, data: { authorId: actorId } });
  await tx.contactMessageActivity.updateMany({ where: { authorId: userId }, data: { authorId: actorId } });
  await tx.teacherLeadActivity.updateMany({ where: { authorId: userId }, data: { authorId: actorId } });
  await tx.teacherVerificationEvent.updateMany({ where: { actorId: userId }, data: { actorId } });

  // Optional "who did this" links → cleared.
  await tx.aiBlogDraft.updateMany({ where: { authorId: userId }, data: { authorId: null } });
  await tx.questionVersion.updateMany({ where: { reviewedById: userId }, data: { reviewedById: null } });
  await tx.evaluation.updateMany({ where: { evaluatedById: userId }, data: { evaluatedById: null } });
  await tx.recommendation.updateMany({ where: { overriddenById: userId }, data: { overriddenById: null } });

  // --- The account itself (everything else cascades) ----------------------
  await tx.user.delete({ where: { id: userId } });
  note(removed, "Account", 1);

  return { user: { id: user.id, name: user.name, email: user.email, role: user.role }, removed, reassignedToYou };
}
