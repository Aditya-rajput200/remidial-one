import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { runCommunicationTick } from "@/lib/communication/tick.server";
import { commErrorResponse } from "@/lib/communication/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Communication scheduler: promotes due scheduled campaigns, builds recipient
 * lists, scans automation triggers, advances automation runs and drains the
 * email queue. Call it every minute (Vercel Cron on Pro, or any external
 * scheduler) with `Authorization: Bearer CRON_SECRET`. Every step is
 * idempotent, so overlapping calls are harmless.
 */
function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const provided = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function run(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await runCommunicationTick({ budgetMs: 250_000 }));
  } catch (error) {
    return commErrorResponse(error);
  }
}

export async function GET(request: NextRequest) {
  return run(request);
}

export async function POST(request: NextRequest) {
  return run(request);
}
