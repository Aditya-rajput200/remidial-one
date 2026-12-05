"use client";

import { use, useState } from "react";
import { Clock, ExternalLink, FileWarning, Lock, MessageSquareWarning } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonForm } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { BlogEditor, type BlogPostFormValue } from "@/components/admin/BlogEditor";
import { PostStatusBadge } from "@/components/writer/PostStatusBadge";
import { useWriterStudio } from "@/components/writer/WriterStudioContext";
import { useApi } from "@/lib/client/apiCache";

type WriterPost = BlogPostFormValue & { id: string; reviewNote: string | null; submittedAt: string | null };

export default function WriterEditPostPage(props: PageProps<"/write/posts/[id]">) {
  const { id } = use(props.params);
  const { trusted } = useWriterStudio();
  const { data, error, isValidating } = useApi<{ post: WriterPost }>(`/api/writer/posts/${id}`);
  const post = data?.post;
  // The editor copies the post into its own state once, when it mounts — so
  // it must mount from FRESH data, never from a cached copy that is still
  // being revalidated (that copy may predate the last autosave, and editing
  // it would save the old text back over the new). Captured once; later
  // background refreshes don't remount the editor mid-edit.
  const [editorPost, setEditorPost] = useState<WriterPost | null>(null);
  if (!editorPost && post && !isValidating) setEditorPost(post);

  if (error && !post) {
    return <EmptyState icon={FileWarning} title="Post not found" description="It may have been deleted." />;
  }

  const locked = post?.status === "PUBLISHED" && !trusted;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={post ? post.title || "Untitled post" : "Edit post"}
        action={post ? <PostStatusBadge status={post.status} /> : undefined}
      />

      {post?.status === "CHANGES_REQUESTED" ? (
        <div className="flex gap-3 rounded-2xl border border-error/30 bg-error/5 p-4 text-sm text-ink">
          <MessageSquareWarning className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden />
          <div>
            <p className="font-semibold">Your editor asked for changes</p>
            {post.reviewNote ? <p className="mt-1 whitespace-pre-line text-ink/80">{post.reviewNote}</p> : null}
            <p className="mt-1 text-ink/70">Make the edits, then press “Submit for review” again.</p>
          </div>
        </div>
      ) : null}
      {post?.status === "IN_REVIEW" ? (
        <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-ink">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
          <p>
            Submitted for review{post.submittedAt ? ` on ${new Date(post.submittedAt).toLocaleDateString()}` : ""}. You can
            still make small fixes — they&apos;re saved to the same submission.
          </p>
        </div>
      ) : null}

      {post === undefined || (!editorPost && !locked) ? (
        <SkeletonForm fields={5} />
      ) : locked ? (
        <div className="flex flex-col items-start gap-4 rounded-3xl border border-border bg-white p-8">
          <Lock className="h-6 w-6 text-muted" aria-hidden />
          <div>
            <h2 className="text-lg font-semibold text-ink">This post is live</h2>
            <p className="mt-1 max-w-xl text-sm text-muted">
              Published posts are locked so changes always go through an editor. If something needs updating, reply to
              your editor or contact the Remedial One team with the change.
            </p>
          </div>
          <Button href={`/blog/${post.slug}`} variant="secondary-outline" className="gap-1.5">
            View live post <ExternalLink className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      ) : (
        editorPost && <BlogEditor key={editorPost.id} initial={editorPost} mode="writer" trustedWriter={trusted} />
      )}
    </div>
  );
}
