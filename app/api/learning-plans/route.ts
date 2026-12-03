import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createPlanSchema } from "@/lib/validation/learningPlans";
import { adminPlanSelect, feeRows } from "@/lib/plans/plans";

/**
 * Learning plans (Plan A / Plan A+) and their class-wise hourly fees — the
 * admin side. Students read their own slice through /api/student/plans.
 */
export async function GET() {
  try {
    await requirePermission("packages.manage");
    const plans = await prisma.learningPlan.findMany({
      select: adminPlanSelect,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ plans });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("packages.manage");
    const input = createPlanSchema.parse(await request.json());

    const clash = await prisma.learningPlan.findUnique({ where: { code: input.code }, select: { id: true } });
    if (clash) return NextResponse.json({ error: `A plan with the code "${input.code}" already exists.` }, { status: 409 });

    const created = await prisma.learningPlan.create({
      data: {
        code: input.code,
        name: input.name,
        tagline: input.tagline,
        description: input.description,
        bestFor: input.bestFor || null,
        features: input.features,
        basePlanId: input.basePlanId ?? null,
        isFeatured: input.isFeatured,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
        updatedById: actor.id,
        fees: { create: feeRows(input.fees) },
      },
      select: adminPlanSelect,
    });

    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.LEARNING_PLAN_CREATED,
      resourceType: "LearningPlan",
      resourceId: created.id,
      metadata: { code: created.code, name: created.name, feeRows: created.fees.length },
    });

    return NextResponse.json({ plan: created }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
