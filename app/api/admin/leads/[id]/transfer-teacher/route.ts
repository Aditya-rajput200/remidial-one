import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { transferToTeacherLeads } from "@/lib/leads/service";

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("leads.manage");
    const { id } = await params;
    const teacherLead = await transferToTeacherLeads(actor, "counselling", id);
    return NextResponse.json({ teacherLeadId: teacherLead.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
