import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize";
import { contentUpdatedPatch } from "@/lib/blog/contentUpdate";
import { uniqueBlogSlug } from "@/lib/blog/slugify";
import { recordUrlChange, releasePathForLivePage } from "@/lib/seo/urlRedirects";
import { updateBlogPostSchema } from "@/lib/validation/blog";
import { createNotification } from "@/lib/notifications/create";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("cms.read");
    const { id } = await params;

    const post = await prisma.blogPost.findUnique({
      where: { id },
      include: {
        author: {
          select: {
            name: true,
            writerProfile: { select: { displayName: true, headline: true, slug: true, status: true, trusted: true } },
          },
        },
        reviewedBy: { select: { name: true } },
      },
    });
    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    return NextResponse.json({ post });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePermission("cms.update");
    const { id } = await params;
    const body = updateBlogPostSchema.parse(await request.json());

    const existing = await prisma.blogPost.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    const isPublishing = body.status === "PUBLISHED" && existing.status !== "PUBLISHED";
    if (body.status === "PUBLISHED") {
      await requirePermission("cms.publish");
    }
    // Sending a writer's submission back is an editorial decision too.
    const requestingChanges = body.status === "CHANGES_REQUESTED" && existing.status !== "CHANGES_REQUESTED";
    if (requestingChanges) {
      await requirePermission("cms.publish");
      if (!body.reviewNote?.trim()) {
        return NextResponse.json({ error: "Tell the writer what to change." }, { status: 400 });
      }
    }
    if (body.status === "IN_REVIEW" && existing.status !== "IN_REVIEW") {
      return NextResponse.json({ error: "Only the writer can submit a post for review." }, { status: 400 });
    }
    // An editor publishing someone else's post is the "reviewed by" signal
    // shown on the public page.
    const reviewingOthers = isPublishing && existing.authorId !== user.id;

    // A title edit alone doesn't change the slug — leave it alone so
    // published links don't silently break; only an explicit slug edit does.
    const slug = body.slug && body.slug !== existing.slug ? await uniqueBlogSlug(body.slug, id) : existing.slug;
    const content = body.content !== undefined ? sanitizeBlogHtml(body.content) : undefined;
    // Public "Updated" date moves only on first publish or a material text edit.
    const contentStamp = contentUpdatedPatch(existing, {
      status: body.status ?? existing.status,
      title: body.title,
      excerpt: body.excerpt,
      content,
    });

    const post = await prisma.blogPost.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        slug,
        ...(body.excerpt !== undefined ? { excerpt: body.excerpt } : {}),
        ...(content !== undefined ? { content } : {}),
        ...(body.coverImageUrl !== undefined ? { coverImageUrl: body.coverImageUrl } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.tags !== undefined ? { tags: body.tags } : {}),
        ...(body.seoTitle !== undefined ? { seoTitle: body.seoTitle } : {}),
        ...(body.seoDescription !== undefined ? { seoDescription: body.seoDescription } : {}),
        ...(body.videoUrl !== undefined ? { videoUrl: body.videoUrl } : {}),
        ...(body.videoSummary !== undefined ? { videoSummary: body.videoSummary } : {}),
        ...(body.videoThumbnailUrl !== undefined ? { videoThumbnailUrl: body.videoThumbnailUrl } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(isPublishing ? { publishedAt: new Date(), reviewNote: null } : {}),
        ...(reviewingOthers ? { reviewedById: user.id, reviewedAt: new Date() } : {}),
        ...(requestingChanges ? { reviewNote: body.reviewNote } : {}),
        ...contentStamp,
      },
    });

    // URL bookkeeping: a live post moved → old URL 301s to the new one (and
    // older redirects are re-pointed, no chains); a post going live at a
    // URL → any redirect parked on that URL is removed.
    if (existing.status === "PUBLISHED" && slug !== existing.slug) {
      await recordUrlChange(`/blog/${existing.slug}`, `/blog/${slug}`, user.id, `Post renamed: "${post.title}"`);
    } else if (post.status === "PUBLISHED") {
      await releasePathForLivePage(`/blog/${slug}`);
    }

    await recordAuditLog({
      actorId: user.id,
      action: isPublishing
        ? "BLOG_POST_PUBLISHED"
        : requestingChanges
          ? "BLOG_POST_CHANGES_REQUESTED"
          : "BLOG_POST_UPDATED",
      resourceType: "BlogPost",
      resourceId: post.id,
    });

    // Tell a guest writer what happened to their submission.
    if ((isPublishing || requestingChanges) && existing.authorId !== user.id) {
      const author = await prisma.user.findUnique({
        where: { id: existing.authorId },
        select: { writerProfile: { select: { id: true } } },
      });
      if (author?.writerProfile) {
        await createNotification({
          userId: existing.authorId,
          type: "GENERAL",
          email: true,
          ...(isPublishing
            ? {
                title: "Your post is live",
                body: `"${post.title}" has been reviewed and published.`,
                linkUrl: `/blog/${post.slug}`,
              }
            : {
                title: "Your editor requested changes",
                body: `"${post.title}": ${body.reviewNote}`,
                linkUrl: `/write/posts/${post.id}`,
              }),
        });
      }
    }

    return NextResponse.json({ post });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePermission("cms.update");
    const { id } = await params;

    const existing = await prisma.blogPost.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    await prisma.blogPost.delete({ where: { id } });

    await recordAuditLog({
      actorId: user.id,
      action: "BLOG_POST_DELETED",
      resourceType: "BlogPost",
      resourceId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
