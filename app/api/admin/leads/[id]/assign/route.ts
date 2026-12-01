import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { assignCounselor } from "@/lib/leads/service";
import { assignCounselorSchema } from "@/lib/validation/leadManagement";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("leads.manage");
    const { id } = await params;
    const { counselorId } = assignCounselorSchema.parse(await request.json());
    await assignCounselor(actor, id, counselorId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
