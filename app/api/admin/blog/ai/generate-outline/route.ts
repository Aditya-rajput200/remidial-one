import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { generateOutlineSchema } from "@/lib/validation/blog-ai";
import { generateOutline } from "@/lib/blog-ai/pipeline";
import { resolveBusinessProfile } from "@/lib/blog-ai/businessProfile";
import { serializeDraft } from "@/lib/blog-ai/serialize";
import { findSimilarPosts } from "@/lib/blog-ai/similarity";
import { Prisma } from "@/lib/generated/prisma/client";

export const maxDuration = 180; // long LLM generation — see lib/blog-ai/client.ts

// Stage 1 of the pipeline. Creates a fresh AiBlogDraft holding the setup
// inputs, calls the LLM with the OUTLINE prompt, stores the outline, and
// leaves the draft at OUTLINE_READY for the human to review.
export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("cms.update");

    if (!checkRateLimit(`blog-ai:${user.id}`, 20, 60 * 60 * 1000)) {
      throw new RateLimitedError("AI blog generation is limited to 20 requests per hour");
    }

    const input = generateOutlineSchema.parse(await request.json());
    const profile = resolveBusinessProfile(input.businessContext);

    const similar = await findSimilarPosts(input.topic, input.primaryKeyword);

    const result = await generateOutline({
      topic: input.topic,
      primaryKeyword: input.primaryKeyword,
      secondaryKeywords: input.secondaryKeywords,
      targetWordCount: input.targetWordCount,
      searchIntent: input.searchIntent,
      businessContext: input.businessContext,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error, code: result.code }, { status: 502 });
    }

    const draft = await prisma.aiBlogDraft.create({
      data: {
        topic: input.topic,
        primaryKeyword: input.primaryKeyword,
        secondaryKeywords: input.secondaryKeywords as unknown as Prisma.InputJsonValue,
        searchIntent: input.searchIntent,
        targetWordCount: input.targetWordCount,
        category: input.category,
        outline: result.outline as unknown as Prisma.InputJsonValue,
        metaDescription: result.outline.metaDescription,
        title: result.outline.titleOptions[0] ?? "",
        status: "OUTLINE_READY",
        authorType: "AI",
        authorId: user.id,
        businessContext: input.businessContext
          ? (profile as unknown as Prisma.InputJsonValue)
          : undefined,
        tokensUsed: result.tokensUsed,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_OUTLINE_GENERATED",
      resourceType: "AiBlogDraft",
      resourceId: draft.id,
      metadata: { topic: input.topic, primaryKeyword: input.primaryKeyword, tokensUsed: result.tokensUsed },
    });

    return NextResponse.json(
      {
        draft: serializeDraft(draft),
        similarPosts: similar.map((s) => ({
          title: s.title,
          slug: s.slug,
          kind: s.kind,
          score: Math.round(s.score * 100),
        })),
      },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
