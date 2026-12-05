import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { approveSchema } from "@/lib/validation/blog-ai";
import { serializeDraft } from "@/lib/blog-ai/serialize";
import {
  markdownToBlogHtml,
  excerptFromMarkdown,
  resolveInternalLinks,
  extractLeadingH1,
  type InternalLink,
} from "@/lib/blog-ai/markdown";
import { propagatePublishedPost } from "@/lib/blog-ai/publish";
import { normalizeSourcedFacts, sourcesMarkdownBlock } from "@/lib/blog-ai/facts";
import { computeReviewDueAt } from "@/lib/blog-ai/freshness";
import { contentUpdatedPatch } from "@/lib/blog/contentUpdate";
import { Prisma } from "@/lib/generated/prisma/client";

export const maxDuration = 60;

// Stage 4: the human approves. Applies manual edits, resolves internal-link
// placeholders into real URLs, graduates the draft into a real published
// BlogPost, then revalidates the blog routes + sitemap and pings IndexNow.
export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("cms.publish");
    const input = approveSchema.parse(await request.json());

    const draft = await prisma.aiBlogDraft.findUnique({ where: { id: input.blogPostId } });
    if (!draft) return NextResponse.json({ error: "Draft not found" }, { status: 404 });
    if (draft.status === "REJECTED") {
      return NextResponse.json({ error: "This draft was rejected. Regenerate it before publishing." }, { status: 409 });
    }

    const aiMarkdown = draft.content;
    if (!aiMarkdown) {
      return NextResponse.json({ error: "This draft has no content to publish yet." }, { status: 409 });
    }

    // Manual edits from the review screen win over the stored AI output.
    const editedMarkdown = input.finalContent?.trim() || aiMarkdown;
    const isEdited = editedMarkdown.trim() !== aiMarkdown.trim();

    // Resolve [LINK: anchor -> target type] placeholders; explicit overrides
    // from the internalLinks editor take precedence. Unmatched placeholders
    // are dropped to plain text (see resolveInternalLinks — no fallback page).
    const overrides: InternalLink[] = input.internalLinks ?? [];
    const { markdown: resolvedMarkdown, links, dropped } = resolveInternalLinks(editedMarkdown, overrides);

    // Append a "## Sources" list from the facts that carry a source URL.
    const sourcesUsed = draft.sourcesUsed ? normalizeSourcedFacts(draft.sourcesUsed) : [];
    const sourcedFacts = normalizeSourcedFacts(draft.sourcedFacts);
    const sourcesBlock = sourcesMarkdownBlock(sourcesUsed.length ? sourcesUsed : sourcedFacts);

    const { body: bodyWithoutH1 } = extractLeadingH1(resolvedMarkdown);
    const html = markdownToBlogHtml(bodyWithoutH1 + sourcesBlock);
    const reviewDueAt = computeReviewDueAt(bodyWithoutH1);

    const title = input.finalTitle?.trim() || draft.title || "Untitled post";
    const metaDescription = input.finalMetaDescription?.trim() || draft.metaDescription || "";
    const excerpt = metaDescription || excerptFromMarkdown(bodyWithoutH1);
    const slug = draft.slug ?? undefined;
    if (!slug) {
      return NextResponse.json({ error: "This draft has no slug. Regenerate the draft first." }, { status: 409 });
    }

    const faqSchema = Array.isArray(draft.faqSchema) && draft.faqSchema.length
      ? (draft.faqSchema as unknown as Prisma.InputJsonValue)
      : Prisma.DbNull;

    // Create the BlogPost (or update it, if this draft was published before).
    // A re-publish only moves the public "Updated" date for a material edit.
    const previous = draft.blogPostId
      ? await prisma.blogPost.findUnique({
          where: { id: draft.blogPostId },
          select: { status: true, title: true, excerpt: true, content: true },
        })
      : null;
    const now = new Date();
    const contentStamp = contentUpdatedPatch(previous, { status: "PUBLISHED", title, excerpt, content: html }, now);
    const post = draft.blogPostId
      ? await prisma.blogPost.update({
          where: { id: draft.blogPostId },
          data: {
            title,
            excerpt,
            content: html,
            coverImageUrl: draft.coverImageUrl,
            category: draft.category || null,
            seoTitle: title,
            seoDescription: metaDescription || null,
            faqSchema,
            status: "PUBLISHED",
            ...contentStamp,
          },
        })
      : await prisma.blogPost.create({
          data: {
            title,
            slug,
            excerpt,
            content: html,
            coverImageUrl: draft.coverImageUrl,
            category: draft.category || null,
            tags: [],
            seoTitle: title,
            seoDescription: metaDescription || null,
            faqSchema,
            status: "PUBLISHED",
            publishedAt: now,
            contentUpdatedAt: now,
            authorId: user.id,
          },
        });

    const updatedDraft = await prisma.aiBlogDraft.update({
      where: { id: draft.id },
      data: {
        status: "PUBLISHED",
        publishedAt: draft.publishedAt ?? new Date(),
        reviewDueAt,
        content: editedMarkdown,
        internalLinks: links as unknown as Prisma.InputJsonValue,
        title,
        metaDescription: metaDescription || null,
        authorType: isEdited ? "HUMAN_EDITED" : "AI",
        authorId: user.id,
        blogPostId: post.id,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_PUBLISHED",
      resourceType: "AiBlogDraft",
      resourceId: draft.id,
      metadata: {
        blogPostId: post.id,
        slug,
        authorType: isEdited ? "HUMAN_EDITED" : "AI",
        droppedLinks: dropped,
        reviewDueAt: reviewDueAt?.toISOString() ?? null,
      },
    });

    // Best-effort — never blocks or rolls back the publish above.
    const { liveUrl, indexNow } = await propagatePublishedPost(slug);

    return NextResponse.json({
      draft: serializeDraft(updatedDraft),
      liveUrl,
      indexNow,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
