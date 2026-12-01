import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { cancelDemo, completeDemo, recordDemoFeedback, rescheduleDemo } from "@/lib/demos/service";
import { demoActionSchema } from "@/lib/validation/demos";

// One endpoint for the demo lifecycle: reschedule / cancel / complete /
// feedback. Each action's rules live in lib/demos/service.ts.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("demos.manage");
    const { id } = await params;
    const body = demoActionSchema.parse(await request.json());
    switch (body.action) {
      case "reschedule": {
        const { action: _a, ...input } = body;
        void _a;
        return NextResponse.json(await rescheduleDemo(actor, id, input));
      }
      case "cancel":
        return NextResponse.json(await cancelDemo(actor, id, body.reason));
      case "complete": {
        const { action: _a, ...input } = body;
        void _a;
        await completeDemo(actor, id, input);
        return NextResponse.json({ ok: true });
      }
      case "feedback": {
        const { action: _a, ...input } = body;
        void _a;
        await recordDemoFeedback(actor, id, input);
        return NextResponse.json({ ok: true });
      }
    }
  } catch (error) {
    return errorResponse(error);
  }
}
