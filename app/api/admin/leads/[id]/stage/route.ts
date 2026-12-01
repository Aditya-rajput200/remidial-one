import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { changeStageManually } from "@/lib/leads/service";
import { changeStageSchema } from "@/lib/validation/leadManagement";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("leads.manage");
    const { id } = await params;
    const { stage, reason } = changeStageSchema.parse(await request.json());
    const changed = await changeStageManually(actor, id, stage, reason);
    return NextResponse.json({ ok: true, changed });
  } catch (error) {
    return errorResponse(error);
  }
}
