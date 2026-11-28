import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { assignPackageSchema } from "@/lib/validation/payments";
import { assignPackage, requestPayment } from "@/lib/payments/packages";
import { loadPackageBalances } from "@/lib/payments/balance";
import { isRazorpayConfigured, isRazorpayTestMode } from "@/lib/payments/razorpay";

/** Every package assigned to this student, with live derived balances. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("students.read");
    const { id } = await params;

    const student = await prisma.studentProfile.findUnique({ where: { id }, select: { id: true } });
    if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });

    const balances = await loadPackageBalances(id);
    return NextResponse.json({
      packages: balances,
      gateway: { configured: isRazorpayConfigured(), testMode: isRazorpayTestMode() },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Assigns a package. `requestPaymentNow` additionally creates the Razorpay
 * link and emails the payer — but assignment and payment stay separate
 * operations underneath, so a provider failure leaves a DRAFT package the
 * counsellor can retry rather than nothing at all.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("packages.manage");
    const { id } = await params;
    const input = assignPackageSchema.parse(await request.json());

    const assigned = await assignPackage(actor, id, {
      packageId: input.packageId,
      name: input.name,
      kind: input.kind,
      classesPurchased: input.classesPurchased,
      priceMinor: input.price,
      currency: input.currency,
      validityDays: input.validityDays,
      paymentDueDate: input.paymentDueDate,
      subjectIds: input.subjectIds,
      notes: input.notes,
    });

    if (!input.requestPaymentNow) {
      return NextResponse.json({ studentPackage: assigned, paymentRequested: false }, { status: 201 });
    }

    // Requesting payment needs its own permission — assigning a package and
    // asking a parent for money are different authorities.
    await requirePermission("payments.request");
    const payment = await requestPayment(actor, assigned.id);
    return NextResponse.json(
      { studentPackage: assigned, paymentRequested: true, payUrl: payment.payUrl },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
