import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { runJob } from "@/lib/billing/jobs";
import { retryFailedReminders, runFeeReminders, sendTestReminder } from "@/lib/billing/reminders";
import { getBillingPolicy } from "@/lib/billing/settings";
import { BillingValidationError } from "@/lib/billing/errors";

const STATUSES = ["PENDING", "SENT", "FAILED", "SKIPPED"] as const;

/** Delivery log of fee reminders. */
export async function GET(request: NextRequest) {
  try {
    await requirePermission("payments.read");
    const raw = request.nextUrl.searchParams.get("status");
    const status = STATUSES.find((s) => s === raw);
    const rows = await prisma.feeReminder.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, take: 200 });
    const users = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.recipientUserId))] } }, select: { id: true, name: true } });
    const name = new Map(users.map((u) => [u.id, u.name]));
    return NextResponse.json({ reminders: rows.map((r) => ({ ...r, recipientName: name.get(r.recipientUserId) ?? "—" })) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** { action: "test" | "run" | "retry" }. "run" uses the same dedupe keys, so it can't double-send. */
export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("fees.manage");
    const { action } = (await request.json()) as { action?: string };
    const policy = await getBillingPolicy();
    if (action === "test") return NextResponse.json(await sendTestReminder(actor));
    if (action === "run") {
      return NextResponse.json(await runJob("billing.reminders.manual", new Date().toISOString().slice(0, 16), () => runFeeReminders(policy)));
    }
    if (action === "retry") return NextResponse.json(await retryFailedReminders(policy));
    throw new BillingValidationError("Unknown action");
  } catch (error) {
    return errorResponse(error);
  }
}
