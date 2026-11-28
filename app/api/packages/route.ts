import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { createPackageSchema } from "@/lib/validation/payments";
import { isRazorpayConfigured, isRazorpayTestMode } from "@/lib/payments/razorpay";

const select = {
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
} as const;

/**
 * The package catalog. Readable by anyone who can assign one, so the
 * onboarding and scheduling screens can offer them, and it reports the
 * gateway's configuration state so the UI can say "payments aren't wired up"
 * instead of failing at the moment a counsellor clicks pay.
 */
export async function GET(request: NextRequest) {
  try {
    await requirePermission("packages.manage");
    const includeRetired = request.nextUrl.searchParams.get("includeRetired") === "true";

    const packages = await prisma.package.findMany({
      where: includeRetired ? {} : { isActive: true },
      select,
      orderBy: [{ isActive: "desc" }, { priceMinor: "asc" }],
    });

    return NextResponse.json({
      packages,
      gateway: {
        provider: "RAZORPAY",
        configured: isRazorpayConfigured(),
        testMode: isRazorpayTestMode(),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("packages.manage");
    const input = createPackageSchema.parse(await request.json());

    const created = await prisma.package.create({
      data: {
        name: input.name,
        description: input.description,
        kind: input.kind,
        classCount: input.classCount,
        // Already converted to paise by the schema.
        priceMinor: input.price,
        currency: input.currency,
        validityDays: input.validityDays,
        createdById: actor.id,
        ...(input.subjectIds.length > 0
          ? { subjects: { connect: input.subjectIds.map((id) => ({ id })) } }
          : {}),
      },
      select,
    });

    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.CATALOG_PACKAGE_CREATED,
      resourceType: "Package",
      resourceId: created.id,
      metadata: { name: created.name, priceMinor: created.priceMinor, classCount: created.classCount },
    });

    return NextResponse.json({ package: created }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
