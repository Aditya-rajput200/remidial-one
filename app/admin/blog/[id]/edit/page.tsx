"use client";

import { use, useEffect, useState } from "react";
import { ExternalLink, FileWarning, UserRoundPen } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonForm } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { BlogEditor, type BlogPostFormValue } from "@/components/admin/BlogEditor";
import { PostStatusBadge } from "@/components/writer/PostStatusBadge";

type AdminPost = BlogPostFormValue & {
  reviewNote?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  author?: {
    name: string;
    writerProfile: { displayName: string; headline: string; slug: string; status: string; trusted: boolean } | null;
  };
  reviewedBy?: { name: string } | null;
};

export default function EditBlogPostPage(props: PageProps<"/admin/blog/[id]/edit">) {
  const { id } = use(props.params);
  const [post, setPost] = useState<AdminPost | null | undefined>(undefined);

  useEffect(() => {
    fetch(`/api/admin/blog/${id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => setPost(body?.post ?? null));
  }, [id]);

  const writer = post?.author?.writerProfile;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={post?.status === "IN_REVIEW" ? "Review submission" : "Edit Post"}
        description={
          post?.status === "IN_REVIEW"
            ? "Edit if needed, then publish — or send it back with notes for the writer."
            : "Update and republish this post."
        }
        action={post ? <PostStatusBadge status={post.status} /> : undefined}
      />

      {writer ? (
        <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-border bg-white p-4 text-sm">
          <UserRoundPen className="mt-0.5 h-5 w-5 shrink-0 text-lime-ink" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">
              Guest writer: {writer.displayName}
              {writer.trusted ? <span className="ml-2 text-xs font-medium text-muted">(trusted)</span> : null}
            </p>
            <p className="text-muted">{writer.headline}</p>
            {post?.submittedAt ? (
              <p className="mt-1 text-xs text-muted-2">Submitted {new Date(post.submittedAt).toLocaleString()}</p>
            ) : null}
            {post?.status === "CHANGES_REQUESTED" && post.reviewNote ? (
              <p className="mt-2 rounded-lg bg-surface p-2 text-ink/80">Your note to the writer: {post.reviewNote}</p>
            ) : null}
            {post?.reviewedBy && post.reviewedAt ? (
              <p className="mt-1 text-xs text-muted-2">
                Reviewed by {post.reviewedBy.name} on {new Date(post.reviewedAt).toLocaleDateString()}
              </p>
            ) : null}
          </div>
          {writer.status === "APPROVED" ? (
            <a
              href={`/blog/authors/${writer.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink"
            >
              Author page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : null}
        </div>
      ) : null}

      {post === undefined ? (
        <SkeletonForm fields={5} />
      ) : post === null ? (
        <EmptyState icon={FileWarning} title="Post not found" description="It may have been deleted." />
      ) : (
        <BlogEditor initial={post} />
      )}
    </div>
  );
}
