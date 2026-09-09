import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { UnauthenticatedError } from "@/lib/auth/errors";
import { cronBatchSchema } from "@/lib/validation/blog-ai";
import { runAutoGenerationBatch } from "@/lib/blog-ai/autoGenerate";

export const maxDuration = 300; // one full pipeline per topic; keep count small

// Daily unattended generation. Two ways in:
//  1. Scheduled — the platform cron sends `Authorization: Bearer <CRON_SECRET>`
//     (Vercel Cron does this automatically when CRON_SECRET is set). GET.
//  2. Manual — a signed-in user with cms.update hits it from the dashboard
//     ("Run now" button). POST.
async function authorize(request: NextRequest): Promise<{ actorId: string | null }> {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (secret && header?.startsWith("Bearer ")) {
    const provided = Buffer.from(header.slice(7));
    const expected = Buffer.from(secret);
    if (provided.length === expected.length && timingSafeEqual(provided, expected)) {
      return { actorId: null };
    }
  }
  // Fall back to a session user.
  const user = await requirePermission("cms.update");
  return { actorId: user.id };
}

async function run(request: NextRequest): Promise<NextResponse> {
  try {
    const { actorId } = await authorize(request);
    const { count } = cronBatchSchema.parse({ count: request.nextUrl.searchParams.get("count") ?? undefined });
    const summary = await runAutoGenerationBatch(actorId, count);
    return NextResponse.json(summary);
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return errorResponse(error);
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return run(request);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return run(request);
}
