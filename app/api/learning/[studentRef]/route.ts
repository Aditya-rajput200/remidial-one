import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { resolveLearningAccess } from "@/lib/learning/access";
import { getLearningSummary } from "@/lib/mastery/summary";

/**
 * A student's learning summary: topic mastery in their current syllabus,
 * strengths, topics needing support, revision due, evidence-based
 * recommendations, XP/streak/badges, recent sets. `studentRef` = a
 * StudentProfile id or "me". Viewers: the student, an approved parent, the
 * student's mentor, students.read staff (lib/learning/access.ts). Read-only.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ studentRef: string }> }) {
  try {
    const user = await requireUser();
    const { studentRef } = await params;
    const { studentId, as } = await resolveLearningAccess(user, studentRef);
    return NextResponse.json({ viewer: as, ...(await getLearningSummary(studentId)) });
  } catch (error) {
    return errorResponse(error);
  }
}
