import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { demoWindow } from "@/lib/teacher/demo-room";

/**
 * Every teacher demo class across applicants, for the Demo Classes dashboard
 * (/admin/teacher-demos). `?view=upcoming` (default: not yet
 * evaluated and not long past) | `past` | `all`.
 */
export async function GET(request: NextRequest) {
  try {
    const actor = await requirePermission("teacher_onboarding.read");
    const view = request.nextUrl.searchParams.get("view") ?? "upcoming";
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60_000);

    const where =
      view === "past"
        ? { OR: [{ result: { not: null } }, { scheduledAt: { lt: dayAgo } }] }
        : view === "all"
          ? {}
          : { result: null, scheduledAt: { gte: dayAgo } };

    const demos = await prisma.teacherDemo.findMany({
      where: where as never,
      orderBy: { scheduledAt: view === "upcoming" ? "asc" : "desc" },
      take: 200,
      select: {
        id: true,
        scheduledAt: true,
        durationMinutes: true,
        subject: true,
        gradeLabel: true,
        topic: true,
        result: true,
        meetingLink: true,
        mentorProfileId: true,
        evaluator: { select: { name: true } },
        mentorProfile: { select: { status: true, user: { select: { name: true, email: true } } } },
      },
    });

    const canManage = await userHasPermission(actor, "teacher_onboarding.manage");

    return NextResponse.json({
      demos: demos.map((d) => {
        const w = demoWindow(d, "host");
        return {
          id: d.id,
          mentorProfileId: d.mentorProfileId,
          teacherName: d.mentorProfile.user.name,
          teacherEmail: d.mentorProfile.user.email,
          applicationStatus: d.mentorProfile.status,
          scheduledAt: d.scheduledAt,
          durationMinutes: d.durationMinutes,
          subject: d.subject,
          gradeLabel: d.gradeLabel,
          topic: d.topic,
          result: d.result,
          evaluatorName: d.evaluator?.name ?? null,
          legacyMeetingLink: d.meetingLink,
          opensAt: w.opensAt,
          closesAt: w.closesAt,
        };
      }),
      can: { manage: canManage },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
