import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { decideDemoJoin, loadDemoForRoom } from "@/lib/teacher/demo-room";
import { demoWhiteboardUpload } from "@/lib/whiteboard/demo";

/** Evaluator adds an image / PDF page to the demo board. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; demoId: string }> }) {
  try {
    const actor = await requirePermission("teacher_onboarding.manage");
    const { id, demoId } = await params;
    const demo = await loadDemoForRoom(demoId);
    if (!demo || demo.mentorProfileId !== id) return NextResponse.json({ error: "Demo not found" }, { status: 404 });

    const decision = decideDemoJoin(demo, "host");
    if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: decision.status });
    return demoWhiteboardUpload(request, demo.id, actor.id);
  } catch (error) {
    return errorResponse(error);
  }
}
