import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { decideDemoJoin, loadDemoForRoom } from "@/lib/teacher/demo-room";
import { demoWhiteboardTicketResponse } from "@/lib/whiteboard/demo";

/** Evaluator's whiteboard ticket for a teacher demo (same permission + window as their video token). */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string; demoId: string }> }) {
  try {
    const actor = await requirePermission("teacher_onboarding.manage");
    const { id, demoId } = await params;
    const demo = await loadDemoForRoom(demoId);
    if (!demo || demo.mentorProfileId !== id) return NextResponse.json({ error: "Demo not found" }, { status: 404 });

    const decision = decideDemoJoin(demo, "host");
    if (!decision.ok) {
      return NextResponse.json({ error: decision.error, code: decision.code, opensAt: decision.opensAt }, { status: decision.status });
    }
    return demoWhiteboardTicketResponse(demo.id, actor.id, "evaluator");
  } catch (error) {
    return errorResponse(error);
  }
}
