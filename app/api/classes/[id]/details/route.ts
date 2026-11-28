import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { joinWindow } from "@/lib/classes/joinWindow";
import { summarizeAttendance } from "@/lib/classes/sessionDetails";

/**
 * Everything an admin needs about one class: schedule, the system's join/leave
 * record summarised per participant, the teacher's own attendance mark, and
 * every moderator who entered (or was refused) — the brief's "record of all
 * authorized Admin meeting access".
 *
 * `bookings.read`, so finance/support can audit attendance without being able
 * to change anything.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("bookings.read");
    const { id } = await params;

    const booking = await prisma.booking.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        scheduledAt: true,
        durationMinutes: true,
        gradeLabel: true,
        plannedTopic: true,
        seriesId: true,
        cancelReason: true,
        rescheduleReason: true,
        actualStartedAt: true,
        actualEndedAt: true,
        completedAt: true,
        mentorRating: true,
        subject: { select: { name: true } },
        student: { select: { id: true, userId: true, user: { select: { name: true } } } },
        mentor: { select: { id: true, userId: true, user: { select: { name: true } } } },
        scheduledBy: { select: { name: true } },
        studentPackage: { select: { id: true, name: true, status: true } },
        attendance: {
          orderBy: { joinedAt: "asc" },
          select: { userId: true, joinedAt: true, leftAt: true, user: { select: { name: true } } },
        },
        report: {
          select: {
            attendance: true,
            topicsCovered: true,
            summary: true,
            understanding: true,
            participation: true,
            remarks: true,
            submittedAt: true,
          },
        },
        _count: { select: { homework: true, notes: true } },
      },
    });
    if (!booking) return NextResponse.json({ error: "Class not found" }, { status: 404 });

    const { closesAt } = joinWindow(booking.scheduledAt, booking.durationMinutes);
    const now = new Date();
    const session = summarizeAttendance(
      booking.attendance.map((row) => ({
        userId: row.userId,
        userName: row.user.name,
        joinedAt: row.joinedAt,
        leftAt: row.leftAt,
      })),
      {
        scheduledAt: booking.scheduledAt,
        durationMinutes: booking.durationMinutes,
        studentUserId: booking.student.userId,
        mentorUserId: booking.mentor.userId,
        until: now < closesAt ? now : closesAt,
      },
    );

    const moderatorAccess = await prisma.auditLog.findMany({
      where: {
        resourceType: "Booking",
        resourceId: id,
        action: { in: ["MEETING_JOINED", "MEETING_JOIN_REFUSED"] },
      },
      orderBy: { createdAt: "asc" },
      select: { action: true, createdAt: true, metadata: true, actor: { select: { name: true } } },
    });

    return NextResponse.json({
      class: {
        id: booking.id,
        status: booking.status,
        scheduledAt: booking.scheduledAt.toISOString(),
        durationMinutes: booking.durationMinutes,
        gradeLabel: booking.gradeLabel,
        plannedTopic: booking.plannedTopic,
        seriesId: booking.seriesId,
        cancelReason: booking.cancelReason,
        rescheduleReason: booking.rescheduleReason,
        actualStartedAt: booking.actualStartedAt?.toISOString() ?? null,
        actualEndedAt: booking.actualEndedAt?.toISOString() ?? null,
        completedAt: booking.completedAt?.toISOString() ?? null,
        score: booking.mentorRating,
        subjectName: booking.subject.name,
        studentId: booking.student.id,
        studentName: booking.student.user.name,
        mentorId: booking.mentor.id,
        mentorName: booking.mentor.user.name,
        scheduledByName: booking.scheduledBy?.name ?? null,
        package: booking.studentPackage,
        homeworkCount: booking._count.homework,
        noteCount: booking._count.notes,
      },
      session,
      report: booking.report ? { ...booking.report, submittedAt: booking.report.submittedAt.toISOString() } : null,
      moderatorAccess: moderatorAccess.map((entry) => ({
        action: entry.action,
        at: entry.createdAt.toISOString(),
        by: entry.actor?.name ?? "Unknown",
        reason: (entry.metadata as { reason?: string } | null)?.reason ?? null,
        // Joins before 2026-11-28 have no mode recorded; they were visible.
        mode: ((entry.metadata as { mode?: string } | null)?.mode ?? null) as "visible" | "hidden" | null,
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
