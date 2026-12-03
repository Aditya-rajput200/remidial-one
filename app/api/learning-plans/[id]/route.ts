import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { updatePlanSchema } from "@/lib/validation/learningPlans";
import { adminPlanSelect, feeRows } from "@/lib/plans/plans";

/**
 * Edits a plan. When `fees` is sent it replaces the plan's whole fee table in
 * one transaction, so the table can never be left half-edited. Plans are
 * retired (isActive:false), not deleted.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("packages.manage");
    const { id } = await params;
    const input = updatePlanSchema.parse(await request.json());

    const existing = await prisma.learningPlan.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    if (input.basePlanId === id) {
      return NextResponse.json({ error: "A plan can't build on itself." }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (input.fees) {
        await tx.learningPlanFee.deleteMany({ where: { planId: id } });
        await tx.learningPlanFee.createMany({ data: feeRows(input.fees).map((f) => ({ ...f, planId: id })) });
      }
      return tx.learningPlan.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.tagline !== undefined ? { tagline: input.tagline } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.bestFor !== undefined ? { bestFor: input.bestFor || null } : {}),
          ...(input.features !== undefined ? { features: input.features } : {}),
          ...(input.basePlanId !== undefined ? { basePlanId: input.basePlanId } : {}),
          ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          updatedById: actor.id,
        },
        select: adminPlanSelect,
      });
    });

    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.LEARNING_PLAN_UPDATED,
      resourceType: "LearningPlan",
      resourceId: id,
      metadata: { changed: Object.keys(input) },
    });

    return NextResponse.json({ plan: updated });
  } catch (error) {
    return errorResponse(error);
  }
}
