import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { cancelDemoBooking, getDemoBookingDetail, updateDemoBooking } from "@/lib/demo-bookings/admin";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("leads.read");
    const { id } = await params;
    return NextResponse.json(await getDemoBookingDetail(id));
  } catch (error) {
    return errorResponse(error);
  }
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), assignedCounselorId: z.string().min(1).nullable() }),
  z.object({ action: z.literal("notes"), internalNotes: z.string().trim().max(4000).nullable() }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(3, "Give a reason.").max(500) }),
]);

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("demos.manage");
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    if (body.action === "assign") await updateDemoBooking(actor, id, { assignedCounselorId: body.assignedCounselorId });
    else if (body.action === "notes") await updateDemoBooking(actor, id, { internalNotes: body.internalNotes || null });
    else await cancelDemoBooking(actor, id, body.reason);
    return NextResponse.json(await getDemoBookingDetail(id));
  } catch (error) {
    return errorResponse(error);
  }
}
