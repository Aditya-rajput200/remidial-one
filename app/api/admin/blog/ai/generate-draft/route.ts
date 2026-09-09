import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { generateDraftSchema } from "@/lib/validation/blog-ai";
import { generateDraft } from "@/lib/blog-ai/pipeline";
import { runQaForDraft } from "@/lib/blog-ai/qa";
import { uniqueBlogAiSlug } from "@/lib/blog-ai/slug";
import { serializeDraft } from "@/lib/blog-ai/serialize";
import { Prisma } from "@/lib/generated/prisma/client";

export const maxDuration = 300; // draft + chained QA are two long LLM calls

// Stage 2 of the pipeline. Writes the full draft from the approved outline
// and any human-supplied facts, then immediately chains into the stage-3 QA
// review so the response carries the draft AND its report together.
export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("cms.update");

    if (!checkRateLimit(`blog-ai:${user.id}`, 20, 60 * 60 * 1000)) {
      throw new RateLimitedError("AI blog generation is limited to 20 requests per hour");
    }

    const input = generateDraftSchema.parse(await request.json());

    const existing = await prisma.aiBlogDraft.findUnique({ where: { id: input.blogPostId } });
    if (!existing) return NextResponse.json({ error: "Draft not found" }, { status: 404 });
    if (existing.status === "PUBLISHED") {
      return NextResponse.json({ error: "This draft is already published." }, { status: 409 });
    }

    const secondaryKeywords = Array.isArray(existing.secondaryKeywords)
      ? (existing.secondaryKeywords as string[])
      : [];

    const result = await generateDraft({
      chosenTitle: input.chosenTitle,
      approvedOutline: input.approvedOutline,
      primaryKeyword: existing.primaryKeyword,
      secondaryKeywords,
      targetWordCount: existing.targetWordCount,
      sourcedFacts: input.sourcedFacts,
      businessContext: existing.businessContext as Record<string, string> | null,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error, code: result.code }, { status: 502 });
    }

    const slug = existing.slug ?? (await uniqueBlogAiSlug(result.meta.slug || input.chosenTitle, existing.id));

    await prisma.aiBlogDraft.update({
      where: { id: existing.id },
      data: {
        title: result.meta.title?.trim() || input.chosenTitle,
        slug,
        content: result.markdown,
        metaDescription: result.meta.metaDescription?.trim() || input.approvedOutline.metaDescription,
        actualWordCount: result.actualWordCount,
        outline: input.approvedOutline as unknown as Prisma.InputJsonValue,
        sourcedFacts: input.sourcedFacts as unknown as Prisma.InputJsonValue,
        faqSchema: (result.meta.schemaFaq ?? []) as unknown as Prisma.InputJsonValue,
        internalLinks: (result.meta.internalLinks ?? []) as unknown as Prisma.InputJsonValue,
        sourcesUsed: (result.meta.sourcesUsed ?? []) as unknown as Prisma.InputJsonValue,
        status: "NEEDS_REVIEW",
        authorType: "AI",
        tokensUsed: { increment: result.tokensUsed },
      },
    });

    // Chain into QA. If QA itself fails we still return the draft (status
    // NEEDS_REVIEW, no report) with a warning so the user can re-run it.
    const qa = await runQaForDraft(existing.id, result.markdown);

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_DRAFT_GENERATED",
      resourceType: "AiBlogDraft",
      resourceId: existing.id,
      metadata: {
        actualWordCount: result.actualWordCount,
        tokensUsed: result.tokensUsed + (qa.ok ? qa.tokensUsed : 0),
        qaVerdict: qa.ok ? qa.report.verdict : null,
      },
    });

    if (!qa.ok) {
      const draft = await prisma.aiBlogDraft.findUnique({ where: { id: existing.id } });
      return NextResponse.json({
        draft: draft ? serializeDraft(draft) : null,
        qaReport: null,
        qaWarning: `Draft saved, but the automated QA review failed: ${qa.error} You can re-run it from the review screen.`,
      });
    }

    return NextResponse.json({ draft: qa.draft, qaReport: qa.report });
  } catch (error) {
    return errorResponse(error);
  }
}
