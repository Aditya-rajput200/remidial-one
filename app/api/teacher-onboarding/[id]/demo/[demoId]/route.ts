import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { teacherDemoEvaluationSchema, teacherDemoScheduleSchema } from "@/lib/validation/teacher";
import { createNotification } from "@/lib/notifications/create";
import { sendEmail } from "@/lib/email/send";
import { teacherDemoCancelledEmail } from "@/lib/email/templates";
import { formatDemoWhen, sendDemoInvite } from "@/lib/teacher/demo-room";
import { completeStage, failStage } from "@/lib/teacher/onboarding";
import { Prisma } from "@/lib/generated/prisma/client";

// Evaluator submits the demo scorecard. PASS advances the DEMO stage; FAIL
// marks it failed; REDEMO_REQUIRED leaves the stage where it is so another
// demo can be scheduled.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; demoId: string }> }) {
  try {
    const actor = await requirePermission("teacher_onboarding.manage");
    const { id, demoId } = await params;
    const body = teacherDemoEvaluationSchema.parse(await request.json());

    const demo = await prisma.teacherDemo.findUnique({ where: { id: demoId }, select: { mentorProfileId: true } });
    if (!demo || demo.mentorProfileId !== id) {
      return NextResponse.json({ error: "Demo not found" }, { status: 404 });
    }

    await prisma.teacherDemo.update({
      where: { id: demoId },
      data: {
        result: body.result,
        ratings: (body.ratings ?? Prisma.DbNull) as Prisma.InputJsonValue | typeof Prisma.DbNull,
        evaluatorComments: body.evaluatorComments,
        evaluatedAt: new Date(),
        evaluatorId: actor.id,
      },
    });

    if (body.result === "PASS") {
      await completeStage(id, "DEMO", actor.id, "Demo passed");
      await prisma.teacherLead.updateMany({ where: { mentorProfileId: id }, data: { status: "DEMO_COMPLETED" } }).catch(() => {});
    } else if (body.result === "FAIL") {
      await failStage(id, "DEMO", actor.id, "Demo failed");
    }

    await recordAuditLog({
      actorId: actor.id,
      action: "TEACHER_DEMO_EVALUATED",
      resourceType: "MentorProfile",
      resourceId: id,
      metadata: { demoId, result: body.result },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}


// Edit / reschedule a demo that hasn't been evaluated yet. A time change
// re-emails the teacher their (unchanged) classroom link with the new time.
const demoUpdateSchema = teacherDemoScheduleSchema.partial();

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string; demoId: string }> }) {
  try {
    const actor = await requirePermission("teacher_onboarding.manage");
    const { id, demoId } = await params;
    const body = demoUpdateSchema.parse(await request.json());

    const demo = await prisma.teacherDemo.findUnique({
      where: { id: demoId },
      select: { mentorProfileId: true, scheduledAt: true, result: true, mentorProfile: { select: { userId: true } } },
    });
    if (!demo || demo.mentorProfileId !== id) {
      return NextResponse.json({ error: "Demo not found" }, { status: 404 });
    }
    if (demo.result) {
      return NextResponse.json({ error: "This demo has already been evaluated — schedule a new one instead." }, { status: 409 });
    }

    const rescheduled = body.scheduledAt !== undefined && body.scheduledAt.getTime() !== demo.scheduledAt.getTime();
    const updated = await prisma.teacherDemo.update({
      where: { id: demoId },
      data: {
        ...(body.scheduledAt !== undefined ? { scheduledAt: body.scheduledAt } : {}),
        ...(body.durationMinutes !== undefined ? { durationMinutes: body.durationMinutes } : {}),
        ...(body.subject !== undefined ? { subject: body.subject } : {}),
        ...(body.topic !== undefined ? { topic: body.topic } : {}),
        ...(body.gradeLabel !== undefined ? { gradeLabel: body.gradeLabel } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
      select: { scheduledAt: true, topic: true },
    });

    if (rescheduled) {
      const when = formatDemoWhen(updated.scheduledAt);
      await createNotification({
        userId: demo.mentorProfile.userId,
        type: "TEACHER_DEMO_SCHEDULED",
        title: "Your demo class was rescheduled",
        body: `New time: ${when} IST${updated.topic ? ` · ${updated.topic}` : ""}`,
        linkUrl: "/mentor/onboarding",
      });
      await sendDemoInvite(demoId, { rescheduled: true });
    }

    await recordAuditLog({
      actorId: actor.id,
      action: rescheduled ? "TEACHER_DEMO_RESCHEDULED" : "TEACHER_DEMO_UPDATED",
      resourceType: "MentorProfile",
      resourceId: id,
      metadata: {
        demoId,
        ...(rescheduled ? { from: demo.scheduledAt.toISOString(), to: updated.scheduledAt.toISOString() } : {}),
      },
    });

    return NextResponse.json({ ok: true, rescheduled });
  } catch (error) {
    return errorResponse(error);
  }
}

// Delete a demo that hasn't been evaluated (scored demos stay as the record).
// Its classroom link stops working; the teacher is told it was cancelled.
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; demoId: string }> }) {
  try {
    const actor = await requirePermission("teacher_onboarding.manage");
    const { id, demoId } = await params;

    const demo = await prisma.teacherDemo.findUnique({
      where: { id: demoId },
      select: {
        mentorProfileId: true,
        scheduledAt: true,
        result: true,
        mentorProfile: { select: { userId: true, user: { select: { name: true, email: true } } } },
      },
    });
    if (!demo || demo.mentorProfileId !== id) {
      return NextResponse.json({ error: "Demo not found" }, { status: 404 });
    }
    if (demo.result) {
      return NextResponse.json({ error: "Evaluated demos are kept as a record and can't be deleted." }, { status: 409 });
    }

    await prisma.teacherDemo.delete({ where: { id: demoId } });

    const isUpcoming = demo.scheduledAt.getTime() > Date.now();
    if (isUpcoming) {
      const when = formatDemoWhen(demo.scheduledAt);
      await createNotification({
        userId: demo.mentorProfile.userId,
        type: "GENERAL",
        title: "Your demo class was cancelled",
        body: `The demo planned for ${when} IST was cancelled. We'll be in touch with a new time.`,
        linkUrl: "/mentor/onboarding",
      });
      const mail = teacherDemoCancelledEmail({ name: demo.mentorProfile.user.name, when });
      await sendEmail({ to: demo.mentorProfile.user.email, subject: mail.subject, html: mail.html });
    }

    await recordAuditLog({
      actorId: actor.id,
      action: "TEACHER_DEMO_DELETED",
      resourceType: "MentorProfile",
      resourceId: id,
      metadata: { demoId, scheduledAt: demo.scheduledAt.toISOString(), teacherNotified: isUpcoming },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
