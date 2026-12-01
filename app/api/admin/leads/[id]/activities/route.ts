import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { logLeadActivity } from "@/lib/leads/service";
import { leadActivitySchema } from "@/lib/validation/leadManagement";

// Counselling / follow-up log. Append-only; a connected call, email or
// WhatsApp moves the lead to Contacted, a scheduled counselling call to
// Counselling — forward only (lib/leads/stages.ts canAutoAdvance).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("leads.manage");
    const { id } = await params;
    const body = leadActivitySchema.parse(await request.json());
    const activity = await logLeadActivity(actor, id, body);
    return NextResponse.json({ activity }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
