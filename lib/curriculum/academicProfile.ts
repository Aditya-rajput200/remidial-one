import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { userHasPermission } from "@/lib/auth/rbac";
import type { User } from "@/lib/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { CurriculumValidationError, withCurriculumStorage } from "@/lib/curriculum/errors";
import { resolveStudentScope } from "@/lib/curriculum/scope";
import { classLabel } from "@/lib/curriculum/stage";
import type { AcademicProfileInput } from "@/lib/validation/curriculum";

type Viewer = Pick<User, "id" | "role">;

/**
 * Who may read / write a student's academic profile:
 * - the student themself,
 * - a parent with an APPROVED ParentChildLink (parent-assisted onboarding for
 *   younger children, §6),
 * - staff holding students.onboard or students.manage (write) / students.read (read).
 * Any other caller gets the same "not found" as a missing student, so the
 * response never confirms a student id exists.
 *
 * `studentRef` is a StudentProfile id, or "me" for the calling student.
 */
export async function resolveAcademicProfileAccess(viewer: Viewer, studentRef: string, mode: "read" | "write") {
  if (studentRef === "me") {
    if (viewer.role !== "STUDENT") throw new ForbiddenError("Student not found");
    const profile = await prisma.studentProfile.findUnique({ where: { userId: viewer.id }, select: { id: true } });
    if (!profile) throw new ForbiddenError("Student not found");
    return { studentId: profile.id, via: "SELF" as const };
  }

  const student = await prisma.studentProfile.findUnique({ where: { id: studentRef }, select: { id: true, userId: true } });
  if (!student) throw new ForbiddenError("Student not found");
  if (student.userId === viewer.id) return { studentId: student.id, via: "SELF" as const };

  if (viewer.role === "PARENT") {
    const link = await prisma.parentChildLink.findFirst({
      where: { studentId: student.id, status: "APPROVED", parent: { userId: viewer.id } },
      select: { id: true },
    });
    if (link) return { studentId: student.id, via: "PARENT" as const };
    throw new ForbiddenError("Student not found");
  }

  const staffKeys = mode === "write" ? (["students.onboard", "students.manage"] as const) : (["students.onboard", "students.manage", "students.read"] as const);
  for (const key of staffKeys) {
    if (await userHasPermission(viewer, key)) return { studentId: student.id, via: "STAFF" as const };
  }
  throw new ForbiddenError("Student not found");
}

export function getAcademicProfile(studentId: string) {
  return withCurriculumStorage(async () => {
    const [profile, scope] = await Promise.all([
      prisma.studentAcademicProfile.findUnique({
        where: { studentId },
        include: {
          board: { select: { id: true, code: true, name: true } },
          academicYear: { select: { id: true, label: true } },
          subjects: { select: { subjectId: true } },
        },
      }),
      resolveStudentScope(studentId),
    ]);
    return {
      profile: profile
        ? {
            boardId: profile.boardId,
            board: profile.board,
            classLevel: profile.classLevel,
            academicYearId: profile.academicYearId,
            academicYear: profile.academicYear,
            subjectIds: profile.subjects.map((s) => s.subjectId),
            stream: profile.stream,
            preferredLanguage: profile.preferredLanguage,
            learningGoals: profile.learningGoals,
            upcomingExam: profile.upcomingExam,
            difficultTopics: profile.difficultTopics,
            examTracks: profile.examTracks,
            updatedAt: profile.updatedAt,
          }
        : null,
      scope,
    };
  });
}

export function saveAcademicProfile(studentId: string, input: AcademicProfileInput, actor: Viewer, via: "SELF" | "PARENT" | "STAFF") {
  return withCurriculumStorage(async () => {
    const [board, year, subjects] = await Promise.all([
      prisma.board.findUnique({ where: { id: input.boardId }, select: { id: true, name: true, isActive: true } }),
      prisma.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true } }),
      prisma.subject.findMany({ where: { id: { in: input.subjectIds }, isPublished: true }, select: { id: true } }),
    ]);
    if (!board?.isActive) throw new CurriculumValidationError("Please choose a board from the list.");
    if (!year) throw new CurriculumValidationError("Please choose an academic year from the list.");
    if (subjects.length !== input.subjectIds.length) throw new CurriculumValidationError("One of the chosen subjects isn't available.");

    const fields = {
      boardId: input.boardId,
      classLevel: input.classLevel,
      academicYearId: input.academicYearId,
      stream: input.stream,
      preferredLanguage: input.preferredLanguage,
      learningGoals: input.learningGoals,
      upcomingExam: input.upcomingExam,
      difficultTopics: input.difficultTopics,
      examTracks: input.examTracks,
      updatedById: actor.id,
    };

    await prisma.$transaction([
      prisma.studentAcademicProfile.upsert({
        where: { studentId },
        update: fields,
        create: { studentId, ...fields },
      }),
      prisma.studentAcademicSubject.deleteMany({ where: { studentId, subjectId: { notIn: input.subjectIds } } }),
      prisma.studentAcademicSubject.createMany({
        data: input.subjectIds.map((subjectId) => ({ studentId, subjectId })),
        skipDuplicates: true,
      }),
      // Older screens (admin student list, counsellor views) still read these
      // free-text fields — keep them truthful. Explicit columns only: never
      // touches onboarding/counsellor fields.
      prisma.studentProfile.update({
        where: { id: studentId },
        data: { grade: classLabel(input.classLevel), board: board.name },
      }),
    ]);

    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.ACADEMIC_PROFILE_SAVED,
      resourceType: "StudentProfile",
      resourceId: studentId,
      metadata: { via, boardId: input.boardId, classLevel: input.classLevel, academicYearId: input.academicYearId, subjects: input.subjectIds.length },
    });

    return getAcademicProfile(studentId);
  });
}
