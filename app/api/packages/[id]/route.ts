import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { updatePackageSchema } from "@/lib/validation/payments";

/**
 * Edits a catalog package. Editing never rewrites history: an assigned
 * StudentPackage holds its own snapshot of name, price and class count, so a
 * price change here only affects future assignments. Retiring (isActive:false)
 * is preferred over deleting for the same reason.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("packages.manage");
    const { id } = await params;
    const input = updatePackageSchema.parse(await request.json());

    const existing = await prisma.package.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Package not found" }, { status: 404 });

    const updated = await prisma.package.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.classCount !== undefined ? { classCount: input.classCount } : {}),
        ...(input.price !== undefined ? { priceMinor: input.price } : {}),
        ...(input.validityDays !== undefined ? { validityDays: input.validityDays } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.subjectIds !== undefined
          ? { subjects: { set: input.subjectIds.map((subjectId) => ({ id: subjectId })) } }
          : {}),
      },
      select: {
        id: true,
        name: true,
        description: true,
        kind: true,
        classCount: true,
        priceMinor: true,
        currency: true,
        validityDays: true,
        isActive: true,
        subjects: { select: { id: true, name: true } },
        _count: { select: { studentPackages: true } },
      },
    });

    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.CATALOG_PACKAGE_UPDATED,
      resourceType: "Package",
      resourceId: id,
      metadata: { changed: Object.keys(input) },
    });

    return NextResponse.json({ package: updated });
  } catch (error) {
    return errorResponse(error);
  }
}
