import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";

// The signed-in teacher's demo classes. Only what the teacher needs: the
// prospective student's first name, class, subject, time and link — no lead
// contact details (those stay with the counsellor).
export async function GET() {
  try {
    const user = await requireRole("MENTOR");
    const mentor = await prisma.mentorProfile.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
    const since = new Date(Date.now() - 60 * 86_400_000);
    const demos = await prisma.demoClass.findMany({
      where: { mentorId: mentor.id, status: { in: ["SCHEDULED", "COMPLETED", "NO_SHOW"] }, scheduledAt: { gte: since } },
      orderBy: { scheduledAt: "desc" },
      take: 100,
      select: {
        id: true,
        status: true,
        scheduledAt: true,
        durationMinutes: true,
        meetingUrl: true,
        instructions: true,
        gradeLabel: true,
        teacherFeedback: true,
        teacherRating: true,
        subject: { select: { name: true } },
        lead: { select: { studentName: true, parentName: true, focusArea: true, learningGoals: true } },
      },
    });
    return NextResponse.json({
      demos: demos.map(({ lead, ...d }) => ({
        ...d,
        studentName: lead.studentName || lead.parentName,
        requirement: lead.focusArea ?? lead.learningGoals ?? null,
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
