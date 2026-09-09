import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { generateAndStoreCover, setCover, clearCover } from "@/lib/blog-ai/coverImage";

export const maxDuration = 180;

const bodySchema = z
  .object({
    prompt: z.string().trim().min(1).max(1500).optional(),
    // A pre-uploaded image URL (manual upload flow) — set it directly, skip generation.
    url: z.string().trim().url().optional(),
  })
  .optional();

// POST: set the cover image — from a supplied `url` (manual upload) or by
// generating one (optionally from `prompt`).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePermission("cms.update");
    const { id } = await params;
    const body = bodySchema.parse(await request.json().catch(() => ({})));

    if (body?.url) {
      const result = await setCover(id, body.url);
      if (!result.ok) {
        return NextResponse.json({ error: result.error, code: result.code }, { status: result.code === "not_found" ? 404 : 400 });
      }
      await recordAuditLog({
        actorId: user.id,
        action: "AI_BLOG_COVER_UPLOADED",
        resourceType: "AiBlogDraft",
        resourceId: id,
      });
      return NextResponse.json({ draft: result.draft });
    }

    if (!checkRateLimit(`blog-ai-image:${user.id}`, 30, 60 * 60 * 1000)) {
      throw new RateLimitedError("Image generation is limited to 30 requests per hour");
    }

    const result = await generateAndStoreCover(id, body?.prompt);

    if (!result.ok) {
      const status = result.code === "not_found" ? 404 : result.code === "not_configured" || result.code === "no_blob" ? 503 : 502;
      return NextResponse.json({ error: result.error, code: result.code }, { status });
    }

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_COVER_GENERATED",
      resourceType: "AiBlogDraft",
      resourceId: id,
    });

    return NextResponse.json({ draft: result.draft });
  } catch (error) {
    return errorResponse(error);
  }
}

// DELETE: remove the cover image.
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePermission("cms.update");
    const { id } = await params;

    const result = await clearCover(id);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.code === "not_found" ? 404 : 500 });
    }

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_COVER_REMOVED",
      resourceType: "AiBlogDraft",
      resourceId: id,
    });

    return NextResponse.json({ draft: result.draft });
  } catch (error) {
    return errorResponse(error);
  }
}
