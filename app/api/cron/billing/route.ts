import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { UnauthenticatedError } from "@/lib/auth/errors";
import { runBillingAutomation } from "@/lib/billing/automation";
import { billingStorageReady } from "@/lib/billing/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Billing automation: payment status sync, stuck-webhook retry, credit
 * expiry, fee reminders, reminder retries, reconciliation. Each step is a
 * persistent JobRun keyed by IST window, so overlapping or repeated calls are
 * harmless. Scheduled: Vercel Cron with `Authorization: Bearer CRON_SECRET`
 * (GET). Manual: a signed-in billing.reconcile holder (POST).
 */
async function authorize(request: NextRequest): Promise<void> {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (secret && header?.startsWith("Bearer ")) {
    const provided = Buffer.from(header.slice(7));
    const expected = Buffer.from(secret);
    if (provided.length === expected.length && timingSafeEqual(provided, expected)) return;
  }
  await requirePermission("billing.reconcile");
}

async function run(request: NextRequest): Promise<NextResponse> {
  try {
    await authorize(request);
    if (!(await billingStorageReady())) return NextResponse.json({ skipped: "Billing migration not applied" });
    return NextResponse.json({ jobs: await runBillingAutomation() });
  } catch (error) {
    if (error instanceof UnauthenticatedError) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return errorResponse(error);
  }
}

export async function GET(request: NextRequest) {
  return run(request);
}

export async function POST(request: NextRequest) {
  return run(request);
}
