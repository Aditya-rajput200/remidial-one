import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { updateRequirement } from "@/lib/students/onboarding";
import { updateRequirementSchema } from "@/lib/validation/students";

/**
 * Edits one subject requirement — including moving it to a different teacher,
 * which requires a reason (see lib/students/onboarding.ts). The student id in
 * the path is checked against the requirement's owner, so a requirement id
 * from another student can't be edited through this route.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; requirementId: string }> },
) {
  try {
    const actor = await requirePermission("students.assign");
    const { id, requirementId } = await params;
    const change = updateRequirementSchema.parse(await request.json());

    const result = await updateRequirement(actor, id, requirementId, change);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
