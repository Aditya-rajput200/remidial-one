"use client";

import { useState } from "react";
import { useApi } from "@/lib/client/apiCache";
import { BadgeCheck, Eye, Newspaper, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { PostStatusBadge } from "@/components/writer/PostStatusBadge";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { DiscoverReadinessCard } from "@/components/admin/blog/DiscoverReadinessCard";
import { confirmToast, toast, toastResponseError } from "@/lib/toast";

type PostRow = {
  id: string;
  slug: string;
  title: string;
  status: "DRAFT" | "PUBLISHED" | "IN_REVIEW" | "CHANGES_REQUESTED";
  category: string | null;
  updatedAt: string;
  viewCount: number;
  submittedAt: string | null;
  author: { name: string; writerProfile: { displayName: string; slug: string } | null };
};

const FILTERS = [
  { key: "", label: "All posts" },
  { key: "IN_REVIEW", label: "Review queue" },
  { key: "CHANGES_REQUESTED", label: "Sent back" },
  { key: "DRAFT", label: "Drafts" },
  { key: "PUBLISHED", label: "Published" },
] as const;

export default function AdminBlogPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("");
  const { data, mutate } = useApi<{ posts?: PostRow[] }>(
    filter ? `/api/admin/blog?status=${filter}` : "/api/admin/blog",
    { keepPreviousData: true },
  );
  const posts = data ? (data.posts ?? []) : null;
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleDelete(id: string) {
    const ok = await confirmToast("Delete this post?", {
      description: "This can't be undone.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    setDeletingId(id);
    const res = await fetch(`/api/admin/blog/${id}`, { method: "DELETE" });
    setDeletingId(null);
    if (!res.ok) {
      await toastResponseError(res, "Could not delete the post.");
      return;
    }
    mutate((prev) => (prev ? { ...prev, posts: (prev.posts ?? []).filter((p) => p.id !== id) } : prev));
    toast.success("Post deleted");
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Blog"
        description="Write and publish posts to the public Remedial One blog."
        action={
          <div className="flex gap-2">
            <Button href="/admin/blog/writers" variant="secondary-outline" className="gap-1.5">
              <BadgeCheck className="h-4 w-4" aria-hidden />
              Writers
            </Button>
            <Button href="/admin/blog/new" variant="primary-lime" className="gap-1.5">
              <Plus className="h-4 w-4" aria-hidden />
              New Post
            </Button>
          </div>
        }
      />

      <DiscoverReadinessCard />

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
          </button>
        ))}
      </div>

      {posts === null ? (
        <SkeletonTable rows={5} cols={4} />
      ) : posts.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Author</th>
                <th className="px-4 py-3 font-medium">Updated</th>
                <th className="px-4 py-3 font-medium">Views</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {posts.map((post) => (
                <tr key={post.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{post.title}</div>
                    {post.category ? <div className="text-xs text-muted">{post.category}</div> : null}
                  </td>
                  <td className="px-4 py-3">
                    <PostStatusBadge status={post.status} />
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {post.author.writerProfile ? (
                      <span className="flex flex-col">
                        <span className="text-ink">{post.author.writerProfile.displayName}</span>
                        <span className="text-xs text-muted-2">Guest writer</span>
                      </span>
                    ) : (
                      post.author.name
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted">{new Date(post.updatedAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-muted">
                    <span className="inline-flex items-center gap-1.5"><Eye className="h-3.5 w-3.5" aria-hidden />{post.viewCount.toLocaleString()}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button href={`/admin/blog/${post.id}/edit`} size="sm" variant="secondary-outline">
                        {post.status === "IN_REVIEW" ? "Review" : "Edit"}
                      </Button>
                      <button
                        type="button"
                        onClick={() => handleDelete(post.id)}
                        disabled={deletingId === post.id}
                        aria-label="Delete post"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-error/10 hover:text-error disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Newspaper}
          title="No posts yet"
          description="Write your first post to publish it to the public blog."
          action={
            <Button href="/admin/blog/new" variant="primary-lime">
              New Post
            </Button>
          }
        />
      )}
    </div>
  );
}
