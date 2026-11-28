import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { userHasPermission } from "@/lib/auth/rbac";
import { aggregateProgress, type ProgressReport } from "@/lib/progress/aggregate";
import type { User } from "@/lib/generated/prisma/client";

/**
 * Loads a student's progress report for whoever is asking, scoped to what
 * they're allowed to see:
 *
 *  - the student: everything about themselves;
 *  - an approved parent: everything about their own child;
 *  - a teacher: only the subjects *they* teach this student — a teacher
 *    doesn't get to read another teacher's reports on the same child;
 *  - staff with `students.read`: everything.
 *
 * Anyone else gets "not found", never a hint that the student exists.
 */
export async function loadProgressReport(
  viewer: Pick<User, "id" | "role">,
  studentProfileId: string,
): Promise<ProgressReport & { student: { id: string; name: string }; scope: "full" | "teacher" }> {
  const student = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      id: true,
      userId: true,
      user: { select: { name: true } },
      parentLinks: { where: { status: "APPROVED" }, select: { parent: { select: { userId: true } } } },
    },
  });
  if (!student) throw new ForbiddenError("Student not found");

  let mentorFilter: { mentor: { userId: string } } | undefined;
  const isSelf = student.userId === viewer.id;
  const isParent = student.parentLinks.some((link) => link.parent.userId === viewer.id);

  if (!isSelf && !isParent) {
    if (viewer.role === "MENTOR") {
      const teaches = await prisma.booking.count({
        where: { studentId: studentProfileId, mentor: { userId: viewer.id } },
      });
      const assigned = await prisma.studentSubjectRequirement.count({
        where: { studentId: studentProfileId, assignedMentor: { userId: viewer.id } },
      });
      if (teaches === 0 && assigned === 0) throw new ForbiddenError("Student not found");
      mentorFilter = { mentor: { userId: viewer.id } };
    } else if (!(await userHasPermission(viewer, "students.read"))) {
      throw new ForbiddenError("Student not found");
    }
  }

  const bookings = await prisma.booking.findMany({
    where: { studentId: studentProfileId, ...(mentorFilter ?? {}) },
    select: {
      id: true,
      scheduledAt: true,
      status: true,
      plannedTopic: true,
      mentorRating: true,
      subject: { select: { id: true, name: true } },
      mentor: { select: { user: { select: { name: true } } } },
      report: {
        select: {
          attendance: true,
          topicsCovered: true,
          understanding: true,
          participation: true,
          strengths: true,
          improvements: true,
          remarks: true,
          submittedAt: true,
        },
      },
      homework: { select: { status: true, dueAt: true } },
    },
    orderBy: { scheduledAt: "asc" },
  });

  const report = aggregateProgress(
    bookings.map((booking) => ({
      id: booking.id,
      scheduledAt: booking.scheduledAt,
      status: booking.status,
      subjectId: booking.subject.id,
      subjectName: booking.subject.name,
      mentorName: booking.mentor.user.name,
      plannedTopic: booking.plannedTopic,
      score: booking.mentorRating,
      report: booking.report,
      homework: booking.homework,
    })),
  );

  return {
    ...report,
    student: { id: student.id, name: student.user.name },
    scope: mentorFilter ? "teacher" : "full",
  };
}
