import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * A student's classes with an attendance summary, filterable by subject,
 * teacher and date range. Attendance comes from the teacher's class report
 * (present / late / absent) and the class status — never typed in here.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("students.read");
    const { id } = await params;
    const sp = request.nextUrl.searchParams;
    const where: Prisma.BookingWhereInput = { studentId: id };
    if (sp.get("subjectId")) where.subjectId = sp.get("subjectId")!;
    if (sp.get("mentorId")) where.mentorId = sp.get("mentorId")!;
    const from = sp.get("from") ? new Date(sp.get("from")!) : null;
    const to = sp.get("to") ? new Date(sp.get("to")!) : null;
    if ((from && !isNaN(+from)) || (to && !isNaN(+to))) {
      where.scheduledAt = { ...(from && !isNaN(+from) ? { gte: from } : {}), ...(to && !isNaN(+to) ? { lte: to } : {}) };
    }

    const [classes, lead, filters] = await Promise.all([
      prisma.booking.findMany({
        where,
        orderBy: { scheduledAt: "desc" },
        take: 300,
        select: {
          id: true,
          scheduledAt: true,
          durationMinutes: true,
          status: true,
          plannedTopic: true,
          rescheduleReason: true,
          cancelReason: true,
          subject: { select: { id: true, name: true } },
          mentor: { select: { id: true, user: { select: { name: true } } } },
          report: { select: { attendance: true } },
          feedback: { select: { overall: true } },
        },
      }),
      prisma.counsellingRequest.findUnique({
        where: { convertedStudentId: id },
        select: { id: true, leadNumber: true, convertedAt: true, source: true },
      }),
      prisma.booking.findMany({
        where: { studentId: id },
        distinct: ["subjectId", "mentorId"],
        select: { subject: { select: { id: true, name: true } }, mentor: { select: { id: true, user: { select: { name: true } } } } },
      }),
    ]);

    const now = Date.now();
    const summary = { scheduled: 0, upcoming: 0, attended: 0, missed: 0, cancelled: 0, rescheduled: 0, awaitingReport: 0 };
    for (const c of classes) {
      const past = c.scheduledAt.getTime() < now;
      if (c.status === "CANCELLED") summary.cancelled += 1;
      else if (c.status === "RESCHEDULED") summary.rescheduled += 1;
      else if (!past && (c.status === "CONFIRMED" || c.status === "PENDING")) summary.upcoming += 1;
      else {
        summary.scheduled += 1;
        const mark = c.report?.attendance;
        if (mark === "PRESENT" || mark === "LATE" || (c.status === "COMPLETED" && !mark)) summary.attended += 1;
        else if (mark === "ABSENT" || c.status === "NO_SHOW") summary.missed += 1;
        else summary.awaitingReport += 1;
      }
    }
    const decided = summary.attended + summary.missed;
    return NextResponse.json({
      classes,
      summary: { ...summary, attendancePercent: decided ? Math.round((summary.attended / decided) * 100) : null },
      convertedFromLead: lead,
      filterOptions: {
        subjects: [...new Map(filters.map((f) => [f.subject.id, f.subject])).values()],
        teachers: [...new Map(filters.map((f) => [f.mentor.id, { id: f.mentor.id, name: f.mentor.user.name }])).values()],
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
