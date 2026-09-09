import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/audit/log";
import { qaReviewSchema } from "@/lib/validation/blog-ai";
import { runQaForDraft } from "@/lib/blog-ai/qa";
import { prisma } from "@/lib/db/prisma";

export const maxDuration = 180;

// Stage 3, standalone. Also chained from generate-draft, but callable on its
// own so a reviewer can re-run QA after editing the draft by hand.
export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("cms.update");

    if (!checkRateLimit(`blog-ai:${user.id}`, 20, 60 * 60 * 1000)) {
      throw new RateLimitedError("AI blog generation is limited to 20 requests per hour");
    }

    const { blogPostId, content, title, metaDescription } = qaReviewSchema.parse(await request.json());

    // Persist manual edits from the review screen first, then review the
    // stored draft so the report matches what the reviewer is looking at.
    if (content !== undefined || title !== undefined || metaDescription !== undefined) {
      const existing = await prisma.aiBlogDraft.findUnique({ where: { id: blogPostId }, select: { id: true, status: true } });
      if (!existing) return NextResponse.json({ error: "Draft not found" }, { status: 404 });
      if (existing.status === "PUBLISHED") {
        return NextResponse.json({ error: "This draft is already published." }, { status: 409 });
      }
      await prisma.aiBlogDraft.update({
        where: { id: blogPostId },
        data: {
          ...(content !== undefined ? { content, authorType: "HUMAN_EDITED" as const } : {}),
          ...(title !== undefined ? { title } : {}),
          ...(metaDescription !== undefined ? { metaDescription } : {}),
        },
      });
    }

    const qa = await runQaForDraft(blogPostId);

    if (!qa.ok) {
      const status = qa.code === "not_found" ? 404 : qa.code === "no_content" ? 409 : 502;
      return NextResponse.json({ error: qa.error, code: qa.code }, { status });
    }

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_QA_REVIEWED",
      resourceType: "AiBlogDraft",
      resourceId: blogPostId,
      metadata: { verdict: qa.report.verdict, tokensUsed: qa.tokensUsed },
    });

    return NextResponse.json({ draft: qa.draft, qaReport: qa.report });
  } catch (error) {
    return errorResponse(error);
  }
}
