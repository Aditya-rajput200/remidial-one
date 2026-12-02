import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { userHasPermission } from "@/lib/auth/rbac";
import type { User } from "@/lib/generated/prisma/client";

export type LearningViewer = "SELF" | "PARENT" | "MENTOR" | "STAFF";

/**
 * Who may see a student's learning data (mastery, recommendations, XP) —
 * the same rule as the existing progress report (lib/progress/report.ts):
 * the student, an APPROVED parent, a mentor who teaches or is assigned to
 * them, or staff with students.read. Read-only for everyone but the student;
 * nobody here can change scores. "me" resolves to the calling student.
 */
export async function resolveLearningAccess(viewer: Pick<User, "id" | "role">, studentRef: string): Promise<{ studentId: string; as: LearningViewer }> {
  const student =
    studentRef === "me"
      ? await prisma.studentProfile.findUnique({ where: { userId: viewer.id }, select: { id: true, userId: true } })
      : await prisma.studentProfile.findUnique({ where: { id: studentRef }, select: { id: true, userId: true } });
  if (!student) throw new ForbiddenError("Student not found");
  if (student.userId === viewer.id) return { studentId: student.id, as: "SELF" };

  if (viewer.role === "PARENT") {
    const link = await prisma.parentChildLink.count({ where: { studentId: student.id, status: "APPROVED", parent: { userId: viewer.id } } });
    if (link) return { studentId: student.id, as: "PARENT" };
    throw new ForbiddenError("Student not found");
  }
  if (viewer.role === "MENTOR") {
    const [teaches, assigned] = await Promise.all([
      prisma.booking.count({ where: { studentId: student.id, mentor: { userId: viewer.id } } }),
      prisma.studentSubjectRequirement.count({ where: { studentId: student.id, assignedMentor: { userId: viewer.id } } }),
    ]);
    if (teaches + assigned > 0) return { studentId: student.id, as: "MENTOR" };
    throw new ForbiddenError("Student not found");
  }
  if (await userHasPermission(viewer, "students.read")) return { studentId: student.id, as: "STAFF" };
  throw new ForbiddenError("Student not found");
}

/** StudentProfile ids a mentor teaches or is assigned to. */
export async function mentorStudentIds(mentorUserId: string): Promise<string[]> {
  const [bookings, requirements] = await Promise.all([
    prisma.booking.findMany({ where: { mentor: { userId: mentorUserId } }, select: { studentId: true }, distinct: ["studentId"] }),
    prisma.studentSubjectRequirement.findMany({ where: { assignedMentor: { userId: mentorUserId } }, select: { studentId: true }, distinct: ["studentId"] }),
  ]);
  return [...new Set([...bookings, ...requirements].map((r) => r.studentId))];
}
