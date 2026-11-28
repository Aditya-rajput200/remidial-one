import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";

/**
 * Everything the onboarding wizard and the assignment controls need to render,
 * in one request: subjects, assignable teachers (with the subjects they list,
 * so the UI can mark a mismatch), and the users who may hold students.
 *
 * Only APPLICATION/REJECTED/SUSPENDED teachers are excluded — an unfinished
 * application must never be assigned to a student. Two things are reported
 * rather than filtered, because hiding them would silently narrow the
 * counsellor's options: `accountActive` (a verified teacher who hasn't set a
 * password yet) and the subject match, which is advisory because most live
 * mentor profiles have no subjects recorded (see lib/students/onboarding.ts).
 */
export async function GET() {
  try {
    await requirePermission("students.assign");

    const [subjects, mentors, counsellors] = await Promise.all([
      prisma.subject.findMany({
        where: { isPublished: true },
        select: { id: true, slug: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.mentorProfile.findMany({
        // Exactly the rule loadAssignableMentors() enforces, so the list can
        // never hide a teacher the API would accept (or offer one it would
        // reject). The login state comes back as a flag instead of a filter:
        // a verified teacher who hasn't set a password yet is assignable, but
        // the counsellor should know they can't sign in yet.
        where: { status: { in: ["ACTIVE", "VERIFIED"] } },
        select: {
          id: true,
          status: true,
          user: { select: { name: true, email: true, status: true } },
          subjects: { select: { id: true, name: true } },
          grades: { select: { name: true } },
        },
        orderBy: { user: { name: "asc" } },
      }),
      prisma.user.findMany({
        where: { status: "ACTIVE", role: { in: ["COUNSELOR", "ADMIN", "SUPER_ADMIN", "SUPPORT_AGENT"] } },
        select: { id: true, name: true, email: true, role: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      subjects,
      mentors: mentors.map((mentor) => ({
        id: mentor.id,
        name: mentor.user.name,
        email: mentor.user.email,
        status: mentor.status,
        accountActive: mentor.user.status === "ACTIVE",
        subjectIds: mentor.subjects.map((subject) => subject.id),
        subjectNames: mentor.subjects.map((subject) => subject.name),
        gradeNames: mentor.grades.map((grade) => grade.name),
      })),
      counsellors,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
