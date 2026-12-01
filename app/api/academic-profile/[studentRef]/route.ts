import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { getAcademicProfile, resolveAcademicProfileAccess, saveAcademicProfile } from "@/lib/curriculum/academicProfile";
import { academicProfileSchema } from "@/lib/validation/curriculum";

type Params = { params: Promise<{ studentRef: string }> };

/**
 * A student's academic profile (board, class, year, subjects, preferences)
 * plus their resolved syllabus scope. `studentRef` is a StudentProfile id,
 * or "me" for the signed-in student. Access: the student, an APPROVED
 * linked parent, or staff with students.onboard / students.manage (write) or
 * students.read (read) — see resolveAcademicProfileAccess.
 */
export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { studentRef } = await params;
    const { studentId } = await resolveAcademicProfileAccess(user, studentRef, "read");
    return NextResponse.json(await getAcademicProfile(studentId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    if (!checkRateLimit(`academic-profile:${user.id}`, 20, 60 * 60 * 1000)) throw new RateLimitedError();
    const { studentRef } = await params;
    const { studentId, via } = await resolveAcademicProfileAccess(user, studentRef, "write");
    const input = academicProfileSchema.parse(await request.json());
    return NextResponse.json(await saveAcademicProfile(studentId, input, user, via));
  } catch (error) {
    return errorResponse(error);
  }
}
