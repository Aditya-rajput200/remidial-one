import "server-only";
import { prisma } from "@/lib/db/prisma";
import { loadPackageBalances } from "@/lib/payments/balance";
import { LeadNotFoundError } from "@/lib/leads/errors";

/**
 * Parent-side data. Every read starts from the parent's APPROVED
 * ParentChildLinks, re-derived server-side on each request — a studentId from
 * the client is only ever used to pick *among* those children, so a parent
 * can never read an unrelated student's record (same 404 either way).
 */

export async function approvedChildren(parentUserId: string) {
  const links = await prisma.parentChildLink.findMany({
    where: { status: "APPROVED", parent: { userId: parentUserId } },
    select: { student: { select: { id: true, grade: true, board: true, user: { select: { name: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  return links.map((l) => ({ id: l.student.id, name: l.student.user.name, grade: l.student.grade, board: l.student.board }));
}

export async function assertParentOf(parentUserId: string, studentId: string) {
  const link = await prisma.parentChildLink.findFirst({
    where: { status: "APPROVED", studentId, parent: { userId: parentUserId } },
    select: { id: true },
  });
  if (!link) throw new LeadNotFoundError("Student not found");
}

export async function childOverview(parentUserId: string, studentId: string) {
  await assertParentOf(parentUserId, studentId);
  const now = new Date();

  const [student, upcoming, recent, statusCounts, reports, results, packages] = await Promise.all([
    prisma.studentProfile.findUniqueOrThrow({
      where: { id: studentId },
      select: {
        id: true,
        grade: true,
        board: true,
        school: true,
        learningGoals: true,
        user: { select: { name: true } },
        requirements: {
          where: { status: "ACTIVE" },
          select: {
            id: true,
            subject: { select: { name: true } },
            assignedMentor: { select: { user: { select: { name: true } } } },
          },
        },
      },
    }),
    prisma.booking.findMany({
      where: { studentId, status: { in: ["PENDING", "CONFIRMED"] }, scheduledAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) } },
      orderBy: { scheduledAt: "asc" },
      take: 10,
      select: {
        id: true,
        scheduledAt: true,
        durationMinutes: true,
        plannedTopic: true,
        subject: { select: { name: true } },
        mentor: { select: { user: { select: { name: true } } } },
      },
    }),
    prisma.booking.findMany({
      where: { studentId, scheduledAt: { lt: now }, status: { in: ["COMPLETED", "NO_SHOW"] } },
      orderBy: { scheduledAt: "desc" },
      take: 10,
      select: {
        id: true,
        scheduledAt: true,
        status: true,
        subject: { select: { name: true } },
        mentor: { select: { user: { select: { name: true } } } },
        report: { select: { attendance: true, topicsCovered: true } },
      },
    }),
    prisma.booking.groupBy({ by: ["status"], where: { studentId }, _count: { _all: true } }),
    prisma.classReport.groupBy({ by: ["attendance"], where: { booking: { studentId } }, _count: { _all: true } }),
    prisma.assessmentResult.findMany({
      where: { studentAssessment: { studentId }, publishedAt: { not: null } },
      orderBy: { publishedAt: "desc" },
      take: 10,
      select: {
        id: true,
        percentage: true,
        totalMarksObtained: true,
        publishedAt: true,
        studentAssessment: { select: { assessment: { select: { title: true } } } },
      },
    }),
    loadPackageBalances(studentId),
  ]);

  const counts = Object.fromEntries(statusCounts.map((s) => [s.status, s._count._all]));
  const att = Object.fromEntries(reports.map((r) => [r.attendance, r._count._all]));
  const attended = (att.PRESENT ?? 0) + (att.LATE ?? 0);
  const marked = attended + (att.ABSENT ?? 0);

  return {
    student,
    upcoming,
    recent,
    classes: {
      completed: counts.COMPLETED ?? 0,
      missed: counts.NO_SHOW ?? 0,
      cancelled: counts.CANCELLED ?? 0,
      scheduled: (counts.CONFIRMED ?? 0) + (counts.PENDING ?? 0),
      attendancePercent: marked ? Math.round((attended / marked) * 100) : null,
    },
    results: results.map((r) => ({
      id: r.id,
      title: r.studentAssessment.assessment.title,
      percentage: Number(r.percentage),
      marks: Number(r.totalMarksObtained),
      publishedAt: r.publishedAt,
    })),
    packages,
  };
}
