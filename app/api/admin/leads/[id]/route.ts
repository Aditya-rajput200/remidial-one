import { NextRequest, NextResponse } from "next/server";
import { requirePermission, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { getLeadDetail } from "@/lib/leads/queries";
import { updateLead } from "@/lib/leads/service";
import { updateLeadSchema } from "@/lib/validation/leadManagement";
import { LeadNotFoundError } from "@/lib/leads/errors";
import { deleteLeads } from "@/lib/leads/deleteLeads";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requirePermission("leads.read");
    const { id } = await params;
    const lead = await getLeadDetail(id);
    if (!lead) throw new LeadNotFoundError();
    const [canManage, canDemo, canConvert] = await Promise.all([
      userHasPermission(viewer, "leads.manage"),
      userHasPermission(viewer, "demos.manage"),
      userHasPermission(viewer, "students.onboard"),
    ]);
    return NextResponse.json({ lead, can: { manage: canManage, demo: canDemo, convert: canConvert } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("leads.manage");
    const { id } = await params;
    const body = updateLeadSchema.parse(await request.json());
    await updateLead(actor, id, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Permanently deletes one lead (spam, duplicate, test). Leads with a paid demo are refused. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("leads.manage");
    const { id } = await params;
    const result = await deleteLeads([id], actor.id);
    if (result.skippedPaid.length) {
      return NextResponse.json(
        { error: "This lead has a paid demo booking — it's kept so the payment stays on record." },
        { status: 409 },
      );
    }
    if (result.deleted === 0) return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
