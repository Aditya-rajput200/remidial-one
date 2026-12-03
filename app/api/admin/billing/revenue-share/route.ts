import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { requireAnyPermission } from "@/lib/billing/auth";
import { revenueShareSchema } from "@/lib/validation/billing";
import { addRevenueShare, listRevenueShares } from "@/lib/billing/admin";

export async function GET() {
  try {
    await requireAnyPermission("fees.manage", "billing.reconcile");
    const [shares, teachers] = await Promise.all([
      listRevenueShares(),
      prisma.mentorProfile.findMany({
        where: { status: { in: ["ACTIVE", "VERIFIED"] } },
        select: { id: true, teacherCode: true, user: { select: { name: true } } },
        orderBy: { user: { name: "asc" } },
      }),
    ]);
    return NextResponse.json({ shares, teachers: teachers.map((t) => ({ id: t.id, code: t.teacherCode, name: t.user.name })) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("fees.manage");
    return NextResponse.json(await addRevenueShare(actor.id, revenueShareSchema.parse(await request.json())), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
