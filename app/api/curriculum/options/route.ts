import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { getCurriculumCatalog } from "@/lib/curriculum/syllabus";
import { withCurriculumStorage } from "@/lib/curriculum/errors";

/**
 * Choices for academic onboarding: active boards, academic years, published
 * subjects, and which board/class/subject/year combinations already have a
 * published syllabus (so the wizard can say "syllabus coming soon" instead of
 * hiding a subject the student actually studies).
 */
export async function GET() {
  try {
    await requireUser();
    const [catalog, available] = await Promise.all([
      getCurriculumCatalog(),
      withCurriculumStorage(() =>
        prisma.syllabus.findMany({
          where: { status: "ACTIVE", board: { isActive: true } },
          select: { boardId: true, classLevel: true, subjectId: true, academicYearId: true },
        }),
      ),
    ]);
    return NextResponse.json({ ...catalog, availableSyllabi: available });
  } catch (error) {
    return errorResponse(error);
  }
}
