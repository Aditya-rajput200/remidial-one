import { NextRequest, NextResponse } from "next/server";
import { requirePermission, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { createParticipantToken } from "@/lib/video/livekit";
import { decideDemoJoin, demoJoinUrl, demoRoomName, demoWindow, loadDemoForRoom } from "@/lib/teacher/demo-room";

/**
 * Staff side of a teacher demo class.
 *  GET  — demo details for the host room + the applicant's join link (to copy).
 *  POST — LiveKit token for the evaluator (room admin, joins visibly as
 *         "Name (Evaluator)"). Opens 60 min early so staff can set up.
 */

async function load(id: string, demoId: string) {
  const demo = await loadDemoForRoom(demoId);
  if (!demo || demo.mentorProfileId !== id) return null;
  return demo;
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string; demoId: string }> }) {
  try {
    const actor = await requirePermission("teacher_onboarding.read");
    const { id, demoId } = await params;
    const demo = await load(id, demoId);
    if (!demo) return NextResponse.json({ error: "Demo not found" }, { status: 404 });
    const canManage = await userHasPermission(actor, "teacher_onboarding.manage");
    const w = demoWindow(demo, "host");
    return NextResponse.json({
      demo: {
        id: demo.id,
        mentorProfileId: demo.mentorProfileId,
        teacherName: demo.mentorProfile.user.name,
        teacherEmail: demo.mentorProfile.user.email,
        scheduledAt: demo.scheduledAt,
        durationMinutes: demo.durationMinutes,
        subject: demo.subject,
        gradeLabel: demo.gradeLabel,
        topic: demo.topic,
        notes: demo.notes,
        result: demo.result,
        ratings: demo.ratings,
        evaluatorComments: demo.evaluatorComments,
        evaluatorName: demo.evaluator?.name ?? null,
        opensAt: w.opensAt,
        closesAt: w.closesAt,
        teacherJoinUrl: canManage ? demoJoinUrl(demo.id) : null,
      },
      can: { manage: canManage },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string; demoId: string }> }) {
  try {
    if (!process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET || !process.env.NEXT_PUBLIC_LIVEKIT_URL) {
      return NextResponse.json(
        { error: "Video isn't configured yet. Set LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and NEXT_PUBLIC_LIVEKIT_URL." },
        { status: 503 },
      );
    }
    const actor = await requirePermission("teacher_onboarding.manage");
    const { id, demoId } = await params;
    const demo = await load(id, demoId);
    if (!demo) return NextResponse.json({ error: "Demo not found" }, { status: 404 });

    const decision = decideDemoJoin(demo, "host");
    if (!decision.ok) {
      return NextResponse.json({ error: decision.error, code: decision.code, opensAt: decision.opensAt }, { status: decision.status });
    }

    const token = await createParticipantToken({
      roomName: demoRoomName(demo.id),
      identity: actor.id,
      name: `${actor.name} (Evaluator)`,
      avatarUrl: actor.avatarUrl,
      ttlSeconds: decision.ttlSeconds,
    });

    await recordAuditLog({
      actorId: actor.id,
      action: "TEACHER_DEMO_ROOM_JOINED",
      resourceType: "MentorProfile",
      resourceId: id,
      metadata: { demoId, as: "evaluator" },
    }).catch(() => {});

    return NextResponse.json({ token, serverUrl: process.env.NEXT_PUBLIC_LIVEKIT_URL, closesAt: decision.closesAt });
  } catch (error) {
    return errorResponse(error);
  }
}
