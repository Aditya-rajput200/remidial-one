import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { runReviewRequestTick, isMissingReviewTable } from "@/lib/reviews/reviews.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Hourly: emails review links after completed demos and after a student's
 * first month, if those switches are on in /admin/reviews (both start off).
 * `Authorization: Bearer CRON_SECRET`. Idempotent.
 */
function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const provided = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await runReviewRequestTick());
  } catch (error) {
    if (isMissingReviewTable(error)) return NextResponse.json({ skipped: "ParentReview table not migrated yet" });
    console.error("[cron/reviews]", error);
    return NextResponse.json({ error: "Review tick failed" }, { status: 500 });
  }
}
