import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { decideDemoJoin, resolveApplicantDemo } from "@/lib/teacher/demo-room";
import { demoWhiteboardTicketResponse } from "@/lib/whiteboard/demo";

/** Applicant teacher's whiteboard ticket — the signed demo link is the credential; same join window as their video. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const r = await resolveApplicantDemo(request, token);
    if (r.limited) return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });
    if (!r.demo) return NextResponse.json({ error: "This demo link is invalid or no longer active." }, { status: 404 });

    const decision = decideDemoJoin(r.demo, "teacher");
    if (!decision.ok) {
      return NextResponse.json({ error: decision.error, code: decision.code, opensAt: decision.opensAt }, { status: decision.status });
    }
    return demoWhiteboardTicketResponse(r.demo.id, r.demo.mentorProfile.user.id, "teacher");
  } catch (error) {
    return errorResponse(error);
  }
}
