import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { generateOutline } from "@/lib/blog-ai/pipeline";
import { serializeDraft } from "@/lib/blog-ai/serialize";
import { Prisma } from "@/lib/generated/prisma/client";

export const maxDuration = 180;

// Runs stage 1 (outline) against an existing QUEUED / GENERATION_FAILED row
// from the bulk topic queue. The dashboard calls this once per row so a big
// batch is processed sequentially with visible progress rather than in one
// long request.
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePermission("cms.update");
    const { id } = await params;

    if (!checkRateLimit(`blog-ai:${user.id}`, 20, 60 * 60 * 1000)) {
      throw new RateLimitedError("AI blog generation is limited to 20 requests per hour");
    }

    const draft = await prisma.aiBlogDraft.findUnique({ where: { id } });
    if (!draft) return NextResponse.json({ error: "Draft not found" }, { status: 404 });
    if (!["QUEUED", "GENERATING", "GENERATION_FAILED", "OUTLINE_READY"].includes(draft.status)) {
      return NextResponse.json(
        { error: `This draft is at "${draft.status}" — it already has an outline.` },
        { status: 409 },
      );
    }

    await prisma.aiBlogDraft.update({
      where: { id },
      data: { status: "GENERATING", generationError: null },
    });

    const secondaryKeywords = Array.isArray(draft.secondaryKeywords)
      ? (draft.secondaryKeywords as string[])
      : [];

    const result = await generateOutline({
      topic: draft.topic,
      primaryKeyword: draft.primaryKeyword,
      secondaryKeywords,
      targetWordCount: draft.targetWordCount,
      searchIntent: draft.searchIntent.toLowerCase(),
      businessContext: draft.businessContext as Record<string, string> | null,
    });

    if (!result.ok) {
      const failed = await prisma.aiBlogDraft.update({
        where: { id },
        data: {
          status: "GENERATION_FAILED",
          generationError: result.error,
          tokensUsed: result.tokensUsed > 0 ? { increment: result.tokensUsed } : undefined,
        },
      });
      await recordAuditLog({
        actorId: user.id,
        action: "AI_BLOG_QUEUE_GENERATION_FAILED",
        resourceType: "AiBlogDraft",
        resourceId: id,
        metadata: { error: result.error, code: result.code },
      });
      return NextResponse.json({ draft: serializeDraft(failed), error: result.error, code: result.code }, { status: 502 });
    }

    const updated = await prisma.aiBlogDraft.update({
      where: { id },
      data: {
        outline: result.outline as unknown as Prisma.InputJsonValue,
        metaDescription: result.outline.metaDescription,
        title: result.outline.titleOptions[0] ?? draft.title,
        status: "OUTLINE_READY",
        generationError: null,
        tokensUsed: { increment: result.tokensUsed },
      },
    });

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_QUEUE_OUTLINE_GENERATED",
      resourceType: "AiBlogDraft",
      resourceId: id,
      metadata: { tokensUsed: result.tokensUsed },
    });

    return NextResponse.json({ draft: serializeDraft(updated) });
  } catch (error) {
    return errorResponse(error);
  }
}
