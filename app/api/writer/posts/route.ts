import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { errorResponse } from "@/lib/api/respond";
import { ForbiddenError } from "@/lib/auth/errors";
import { recordAuditLog } from "@/lib/audit/log";
import { notifyPermissionHolders } from "@/lib/notifications/create";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize";
import { uniqueBlogSlug } from "@/lib/blog/slugify";
import { requireApprovedWriter } from "@/lib/writers/auth";
import { countWords, MIN_SUBMISSION_WORDS, writerPostSchema, canPublishDirectly } from "@/lib/writers/posts";
import { releasePathForLivePage } from "@/lib/seo/urlRedirects";

export async function GET() {
  try {
    const { user } = await requireApprovedWriter();
    const posts = await prisma.blogPost.findMany({
      where: { authorId: user.id },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        category: true,
        coverImageUrl: true,
        reviewNote: true,
        submittedAt: true,
        publishedAt: true,
        updatedAt: true,
        content: true,
      },
    });
    return NextResponse.json({
      posts: posts.map(({ content, ...p }) => ({ ...p, wordCount: countWords(content) })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, profile } = await requireApprovedWriter();
    const body = writerPostSchema.parse(await request.json());

    if (body.status === "PUBLISHED" && !canPublishDirectly(profile)) {
      throw new ForbiddenError("Submit your post for review — an editor will publish it.");
    }
    const content = sanitizeBlogHtml(body.content);
    if (body.status !== "DRAFT" && countWords(content) < MIN_SUBMISSION_WORDS) {
      return NextResponse.json(
        { error: `Posts need at least ${MIN_SUBMISSION_WORDS} words before they can be submitted.` },
        { status: 400 },
      );
    }

    const now = new Date();
    const post = await prisma.blogPost.create({
      data: {
        title: body.title,
        slug: await uniqueBlogSlug(body.slug || body.title),
        excerpt: body.excerpt,
        content,
        coverImageUrl: body.coverImageUrl ?? null,
        category: body.category ?? null,
        tags: body.tags,
        seoTitle: body.seoTitle ?? null,
        seoDescription: body.seoDescription ?? null,
        videoUrl: body.videoUrl ?? null,
        videoSummary: body.videoSummary ?? null,
        videoThumbnailUrl: body.videoThumbnailUrl ?? null,
        status: body.status,
        submittedAt: body.status === "DRAFT" ? null : now,
        publishedAt: body.status === "PUBLISHED" ? now : null,
        contentUpdatedAt: body.status === "PUBLISHED" ? now : null,
        authorId: user.id,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      action: "WRITER_POST_CREATED",
      resourceType: "BlogPost",
      resourceId: post.id,
      metadata: { status: post.status },
    });
    if (post.status === "PUBLISHED") await releasePathForLivePage(`/blog/${post.slug}`);
    if (post.status === "PUBLISHED") {
      // No review step any more — keep editors in the loop on what went live.
      await notifyPermissionHolders("cms.publish", {
        type: "GENERAL",
        title: "Writer published a blog post",
        body: `${profile.displayName}: "${post.title}"`,
        linkUrl: `/admin/blog/${post.id}/edit`,
      });
    }
    if (post.status === "IN_REVIEW") {
      await notifyPermissionHolders("cms.publish", {
        type: "GENERAL",
        title: "Blog post submitted for review",
        body: `${profile.displayName}: "${post.title}"`,
        linkUrl: `/admin/blog/${post.id}/edit`,
      });
    }

    return NextResponse.json({ post }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
