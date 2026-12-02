"use client";

import { useState } from "react";
import { ExternalLink, FileText, PenLine, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { PostStatusBadge } from "@/components/writer/PostStatusBadge";
import { useApi } from "@/lib/client/apiCache";
import { confirmToast, toast, toastResponseError } from "@/lib/toast";
import { cn } from "@/lib/cn";
import type { WriterPostRow } from "@/lib/writers/types";

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Drafts" },
  { key: "IN_REVIEW", label: "In review" },
  { key: "CHANGES_REQUESTED", label: "Changes requested" },
  { key: "PUBLISHED", label: "Published" },
] as const;

export default function WriterPostsPage() {
  const { data, mutate } = useApi<{ posts: WriterPostRow[] }>("/api/writer/posts");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("ALL");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const posts = data?.posts;
  const visible = posts?.filter((p) => filter === "ALL" || p.status === filter);

  async function handleDelete(id: string) {
    const ok = await confirmToast("Delete this post?", { description: "This can't be undone.", confirmLabel: "Delete", destructive: true });
    if (!ok) return;
    setDeletingId(id);
    const res = await fetch(`/api/writer/posts/${id}`, { method: "DELETE" });
    setDeletingId(null);
    if (!res.ok) {
      await toastResponseError(res, "Could not delete the post.");
      return;
    }
    mutate((prev) => (prev ? { posts: prev.posts.filter((p) => p.id !== id) } : prev));
    toast.success("Post deleted");
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="My posts"
        description="Drafts stay private. Submitted posts go to an editor; you'll be notified when they're published or need changes."
        action={
          <Button href="/write/new" variant="primary-lime" className="gap-1.5">
            <PenLine className="h-4 w-4" aria-hidden />
            Write a post
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
              filter === f.key ? "bg-ink text-white" : "bg-white text-ink/70 hover:text-ink",
            )}
          >
            {f.label}
            {posts && f.key !== "ALL" ? ` (${posts.filter((p) => p.status === f.key).length})` : ""}
          </button>
        ))}
      </div>

      {visible === undefined ? (
        <SkeletonTable rows={5} cols={4} />
      ) : visible.length ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Words</th>
                <th className="px-4 py-3 font-medium">Updated</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className="border-b border-border align-top last:border-0">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{p.title}</div>
                    {p.status === "CHANGES_REQUESTED" && p.reviewNote ? (
                      <div className="mt-1 text-xs text-error">Editor: {p.reviewNote}</div>
                    ) : p.category ? (
                      <div className="text-xs text-muted">{p.category}</div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <PostStatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3 text-muted">{p.wordCount.toLocaleString()}</td>
                  <td className="px-4 py-3 text-muted">{new Date(p.updatedAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {p.status === "PUBLISHED" ? (
                        <a
                          href={`/blog/${p.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-ink/15 px-4 text-sm font-medium text-ink hover:border-ink/40"
                        >
                          View <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                        </a>
                      ) : null}
                      <Button href={`/write/posts/${p.id}`} size="sm" variant="secondary-outline">
                        {p.status === "PUBLISHED" ? "Open" : "Edit"}
                      </Button>
                      {p.status !== "PUBLISHED" ? (
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id)}
                          disabled={deletingId === p.id}
                          aria-label="Delete post"
                          className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-error/10 hover:text-error disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={FileText}
          title={filter === "ALL" ? "No posts yet" : "Nothing here"}
          description={filter === "ALL" ? "Your drafts and submissions will appear here." : "No posts with this status."}
          action={
            <Button href="/write/new" variant="primary-lime">
              Write a post
            </Button>
          }
        />
      )}
    </div>
  );
}
