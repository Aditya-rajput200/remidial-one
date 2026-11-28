import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { linkParent } from "@/lib/students/onboarding";
import { parentInputSchema } from "@/lib/validation/students";

/**
 * Links a parent to this student, provisioning their account if the email is
 * new. The link is created APPROVED because a counsellor doing it *is* the
 * approval — there is deliberately no self-service parent linking, which
 * would be a route onto a minor's records
 * (docs/enhancement-audit-and-plan.md §5.7).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("students.assign");
    const { id } = await params;
    const parent = parentInputSchema.parse(await request.json());

    const result = await linkParent(actor, id, parent);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
