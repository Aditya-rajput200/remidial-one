import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { errorResponse } from "@/lib/api/respond";
import { ForbiddenError } from "@/lib/auth/errors";
import { recordAuditLog } from "@/lib/audit/log";
import { notifyPermissionHolders } from "@/lib/notifications/create";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize";
import { uniqueBlogSlug } from "@/lib/blog/slugify";
import { requireApprovedWriter } from "@/lib/writers/auth";
import { releasePathForLivePage } from "@/lib/seo/urlRedirects";
import { canPublishDirectly, countWords, MIN_SUBMISSION_WORDS, WRITER_POST_SELECT, writerPostUpdateSchema } from "@/lib/writers/posts";
import { contentUpdatedPatch } from "@/lib/blog/contentUpdate";

type Ctx = { params: Promise<{ id: string }> };

async function ownPost(id: string, userId: string) {
  return prisma.blogPost.findFirst({ where: { id, authorId: userId }, select: WRITER_POST_SELECT });
}

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireApprovedWriter();
    const post = await ownPost((await params).id, user.id);
    if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
    return NextResponse.json({ post });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Rules: drafts, submissions, and sent-back posts are editable. Writers who
 * can publish directly (all approved writers — see canPublishDirectly) can
 * publish and edit their live posts; otherwise a published post is locked and
 * posts go through IN_REVIEW for an editor to publish.
 */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { user, profile } = await requireApprovedWriter();
    const { id } = await params;
    const body = writerPostUpdateSchema.parse(await request.json());

    const existing = await ownPost(id, user.id);
    if (!existing) return NextResponse.json({ error: "Post not found" }, { status: 404 });

    if (existing.status === "PUBLISHED" && !canPublishDirectly(profile)) {
      throw new ForbiddenError("This post is live. Ask an editor if it needs changes.");
    }
    if (body.status === "PUBLISHED" && !canPublishDirectly(profile)) {
      throw new ForbiddenError("Submit your post for review — an editor will publish it.");
    }

    const content = body.content !== undefined ? sanitizeBlogHtml(body.content) : existing.content;
    const submitting = body.status === "IN_REVIEW" && existing.status !== "IN_REVIEW";
    const publishing = body.status === "PUBLISHED" && existing.status !== "PUBLISHED";
    if ((submitting || publishing) && countWords(content) < MIN_SUBMISSION_WORDS) {
      return NextResponse.json(
        { error: `Posts need at least ${MIN_SUBMISSION_WORDS} words before they can be submitted.` },
        { status: 400 },
      );
    }

    // A live post's URL never changes from the writer side.
    const slug =
      existing.status !== "PUBLISHED" && body.slug && body.slug !== existing.slug
        ? await uniqueBlogSlug(body.slug, id)
        : existing.slug;
    const now = new Date();
    const contentStamp = contentUpdatedPatch(
      existing,
      {
        status: body.status ?? existing.status,
        title: body.title,
        excerpt: body.excerpt,
        content: body.content !== undefined ? content : undefined,
      },
      now,
    );

    const post = await prisma.blogPost.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        slug,
        ...(body.excerpt !== undefined ? { excerpt: body.excerpt } : {}),
        ...(body.content !== undefined ? { content } : {}),
        ...(body.coverImageUrl !== undefined ? { coverImageUrl: body.coverImageUrl } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.tags !== undefined ? { tags: body.tags } : {}),
        ...(body.seoTitle !== undefined ? { seoTitle: body.seoTitle } : {}),
        ...(body.seoDescription !== undefined ? { seoDescription: body.seoDescription } : {}),
        ...(body.videoUrl !== undefined ? { videoUrl: body.videoUrl } : {}),
        ...(body.videoSummary !== undefined ? { videoSummary: body.videoSummary } : {}),
        ...(body.videoThumbnailUrl !== undefined ? { videoThumbnailUrl: body.videoThumbnailUrl } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(submitting ? { submittedAt: now } : {}),
        ...(publishing ? { publishedAt: now, submittedAt: existing.submittedAt ?? now } : {}),
        ...contentStamp,
      },
      select: WRITER_POST_SELECT,
    });

    if (body.status !== undefined && body.status !== existing.status) {
      await recordAuditLog({
        actorId: user.id,
        action: submitting ? "WRITER_POST_SUBMITTED" : publishing ? "WRITER_POST_PUBLISHED" : "WRITER_POST_STATUS_CHANGED",
        resourceType: "BlogPost",
        resourceId: id,
        metadata: { from: existing.status, to: post.status },
      });
    }
    if (publishing) await releasePathForLivePage(`/blog/${post.slug}`);
    if (publishing) {
      // No review step any more — keep editors in the loop on what went live.
      await notifyPermissionHolders("cms.publish", {
        type: "GENERAL",
        title: "Writer published a blog post",
        body: `${profile.displayName}: "${post.title}"`,
        linkUrl: `/admin/blog/${id}/edit`,
      });
    }
    if (submitting) {
      await notifyPermissionHolders("cms.publish", {
        type: "GENERAL",
        title: "Blog post submitted for review",
        body: `${profile.displayName}: "${post.title}"`,
        linkUrl: `/admin/blog/${id}/edit`,
      });
    }

    return NextResponse.json({ post });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const { user } = await requireApprovedWriter();
    const { id } = await params;
    const existing = await ownPost(id, user.id);
    if (!existing) return NextResponse.json({ error: "Post not found" }, { status: 404 });
    if (existing.status === "PUBLISHED") {
      throw new ForbiddenError("Published posts can only be removed by an editor.");
    }
    await prisma.blogPost.delete({ where: { id } });
    await recordAuditLog({ actorId: user.id, action: "WRITER_POST_DELETED", resourceType: "BlogPost", resourceId: id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
