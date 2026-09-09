import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { regenerateSchema } from "@/lib/validation/blog-ai";
import { generateOutline, generateDraft } from "@/lib/blog-ai/pipeline";
import { runQaForDraft } from "@/lib/blog-ai/qa";
import { uniqueBlogAiSlug } from "@/lib/blog-ai/slug";
import { serializeDraft } from "@/lib/blog-ai/serialize";
import { normalizeSourcedFacts } from "@/lib/blog-ai/facts";
import { approvedOutlineSchema } from "@/lib/validation/blog-ai";
import { Prisma } from "@/lib/generated/prisma/client";

export const maxDuration = 300;

// Re-runs a single stage with the reviewer's feedback appended to the prompt,
// overwriting the prior output for that stage.
export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("cms.update");

    if (!checkRateLimit(`blog-ai:${user.id}`, 20, 60 * 60 * 1000)) {
      throw new RateLimitedError("AI blog generation is limited to 20 requests per hour");
    }

    const { blogPostId, stage, feedback } = regenerateSchema.parse(await request.json());

    const draft = await prisma.aiBlogDraft.findUnique({ where: { id: blogPostId } });
    if (!draft) return NextResponse.json({ error: "Draft not found" }, { status: 404 });
    if (draft.status === "PUBLISHED") {
      return NextResponse.json({ error: "This draft is already published." }, { status: 409 });
    }

    const secondaryKeywords = Array.isArray(draft.secondaryKeywords)
      ? (draft.secondaryKeywords as string[])
      : [];
    const businessContext = draft.businessContext as Record<string, string> | null;

    if (stage === "outline") {
      const result = await generateOutline({
        topic: draft.topic,
        primaryKeyword: draft.primaryKeyword,
        secondaryKeywords,
        targetWordCount: draft.targetWordCount,
        searchIntent: draft.searchIntent.toLowerCase(),
        businessContext,
        feedback,
      });
      if (!result.ok) return NextResponse.json({ error: result.error, code: result.code }, { status: 502 });

      const updated = await prisma.aiBlogDraft.update({
        where: { id: draft.id },
        data: {
          outline: result.outline as unknown as Prisma.InputJsonValue,
          metaDescription: result.outline.metaDescription,
          title: result.outline.titleOptions[0] ?? draft.title,
          status: draft.status === "NEEDS_REVIEW" ? "NEEDS_REVIEW" : "OUTLINE_READY",
          tokensUsed: { increment: result.tokensUsed },
        },
      });

      await recordAuditLog({
        actorId: user.id,
        action: "AI_BLOG_OUTLINE_REGENERATED",
        resourceType: "AiBlogDraft",
        resourceId: draft.id,
        metadata: { feedback: feedback ?? null, tokensUsed: result.tokensUsed },
      });

      return NextResponse.json({ draft: serializeDraft(updated) });
    }

    // stage === "draft"
    if (!draft.outline) {
      return NextResponse.json({ error: "Generate and approve an outline before regenerating the draft." }, { status: 409 });
    }
    const approvedOutline = approvedOutlineSchema.parse(draft.outline);

    const result = await generateDraft({
      chosenTitle: draft.title || approvedOutline.titleOptions[0],
      approvedOutline,
      primaryKeyword: draft.primaryKeyword,
      secondaryKeywords,
      targetWordCount: draft.targetWordCount,
      sourcedFacts: normalizeSourcedFacts(draft.sourcedFacts),
      businessContext,
      feedback,
    });
    if (!result.ok) return NextResponse.json({ error: result.error, code: result.code }, { status: 502 });

    const slug = draft.slug ?? (await uniqueBlogAiSlug(result.meta.slug || draft.title || draft.topic, draft.id));

    await prisma.aiBlogDraft.update({
      where: { id: draft.id },
      data: {
        title: result.meta.title?.trim() || draft.title,
        slug,
        content: result.markdown,
        metaDescription: result.meta.metaDescription?.trim() || draft.metaDescription,
        actualWordCount: result.actualWordCount,
        faqSchema: (result.meta.schemaFaq ?? []) as unknown as Prisma.InputJsonValue,
        internalLinks: (result.meta.internalLinks ?? []) as unknown as Prisma.InputJsonValue,
        sourcesUsed: (result.meta.sourcesUsed ?? []) as unknown as Prisma.InputJsonValue,
        status: "NEEDS_REVIEW",
        authorType: "AI",
        tokensUsed: { increment: result.tokensUsed },
      },
    });

    const qa = await runQaForDraft(draft.id, result.markdown);

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_DRAFT_REGENERATED",
      resourceType: "AiBlogDraft",
      resourceId: draft.id,
      metadata: { feedback: feedback ?? null, tokensUsed: result.tokensUsed + (qa.ok ? qa.tokensUsed : 0) },
    });

    if (!qa.ok) {
      const refreshed = await prisma.aiBlogDraft.findUnique({ where: { id: draft.id } });
      return NextResponse.json({
        draft: refreshed ? serializeDraft(refreshed) : null,
        qaReport: null,
        qaWarning: `Draft regenerated, but the QA review failed: ${qa.error}`,
      });
    }

    return NextResponse.json({ draft: qa.draft, qaReport: qa.report });
  } catch (error) {
    return errorResponse(error);
  }
}
