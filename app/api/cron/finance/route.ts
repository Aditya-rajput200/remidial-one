import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { requirePermission } from "@/lib/auth/rbac";
import { UnauthenticatedError } from "@/lib/auth/errors";
import { financeErrorResponse } from "@/lib/finance/route";
import { runFinanceJobs } from "@/lib/finance/jobs";

export const maxDuration = 300;

// Daily finance jobs (Asia/Kolkata): recurring expenses, month summary +
// target alert (days 1–5), payroll reminder (from the 25th), weekly payout /
// unpaid-bill / reconciliation checks. Idempotent per window via JobRun.
//  GET  — platform cron with `Authorization: Bearer <CRON_SECRET>`
//  POST — a signed-in user with finance.manage ("Run now")
function cronAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const provided = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function run(request: NextRequest, allowSession: boolean) {
  try {
    if (!cronAuthorized(request)) {
      if (!allowSession) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      await requirePermission("finance.manage");
    }
    return NextResponse.json({ results: await runFinanceJobs() });
  } catch (error) {
    if (error instanceof UnauthenticatedError) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return financeErrorResponse(error);
  }
}

export const GET = (request: NextRequest) => run(request, false);
export const POST = (request: NextRequest) => run(request, true);
