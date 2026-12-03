import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { sendDemoInvite } from "@/lib/teacher/demo-room";

/** Re-sends the applicant's personal demo-classroom link by email. */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string; demoId: string }> }) {
  try {
    const actor = await requirePermission("teacher_onboarding.manage");
    const { id, demoId } = await params;
    const demo = await prisma.teacherDemo.findUnique({ where: { id: demoId }, select: { mentorProfileId: true } });
    if (!demo || demo.mentorProfileId !== id) return NextResponse.json({ error: "Demo not found" }, { status: 404 });

    await sendDemoInvite(demoId, { reminder: true });
    await recordAuditLog({
      actorId: actor.id,
      action: "TEACHER_DEMO_INVITE_SENT",
      resourceType: "MentorProfile",
      resourceId: id,
      metadata: { demoId },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
