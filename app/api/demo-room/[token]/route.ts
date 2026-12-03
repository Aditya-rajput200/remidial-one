import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { createParticipantToken } from "@/lib/video/livekit";
import { decideDemoJoin, demoRoomName, demoWindow, resolveApplicantDemo } from "@/lib/teacher/demo-room";

/**
 * The applicant teacher's no-login entry to their demo class (link from the
 * "demo scheduled" email). GET = lobby details; POST = LiveKit token, only
 * inside the join window. The signed link is the credential — see
 * lib/teacher/demo-room.ts.
 */

const notFound = () => NextResponse.json({ error: "This demo link is invalid or no longer active." }, { status: 404 });

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const r = await resolveApplicantDemo(request, token);
    if (r.limited) return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });
    const { demo } = r;
    if (!demo) return notFound();
    const w = demoWindow(demo, "teacher");
    return NextResponse.json({
      demo: {
        teacherName: demo.mentorProfile.user.name,
        scheduledAt: demo.scheduledAt,
        durationMinutes: demo.durationMinutes,
        subject: demo.subject,
        gradeLabel: demo.gradeLabel,
        topic: demo.topic,
        opensAt: w.opensAt,
        closesAt: w.closesAt,
      },
      videoConfigured: Boolean(process.env.LIVEKIT_API_KEY && process.env.NEXT_PUBLIC_LIVEKIT_URL),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET || !process.env.NEXT_PUBLIC_LIVEKIT_URL) {
      return NextResponse.json({ error: "The classroom isn't configured yet. Please contact the Remedial One team." }, { status: 503 });
    }
    const { token } = await params;
    const r = await resolveApplicantDemo(request, token);
    if (r.limited) return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });
    const { demo } = r;
    if (!demo) return notFound();

    const decision = decideDemoJoin(demo, "teacher");
    if (!decision.ok) {
      return NextResponse.json({ error: decision.error, code: decision.code, opensAt: decision.opensAt }, { status: decision.status });
    }

    const teacher = demo.mentorProfile.user;
    const livekitToken = await createParticipantToken({
      roomName: demoRoomName(demo.id),
      identity: `demo-teacher-${teacher.id}`,
      name: `${teacher.name} (Teacher)`,
      avatarUrl: teacher.avatarUrl,
      ttlSeconds: decision.ttlSeconds,
    });

    await recordAuditLog({
      actorId: teacher.id,
      action: "TEACHER_DEMO_ROOM_JOINED",
      resourceType: "MentorProfile",
      resourceId: demo.mentorProfileId,
      metadata: { demoId: demo.id, as: "applicant" },
    }).catch(() => {});

    return NextResponse.json({ token: livekitToken, serverUrl: process.env.NEXT_PUBLIC_LIVEKIT_URL, closesAt: decision.closesAt });
  } catch (error) {
    return errorResponse(error);
  }
}
