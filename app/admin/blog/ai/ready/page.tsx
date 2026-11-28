"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Rocket, CheckCircle2, ExternalLink, AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { blogAiApi } from "@/components/admin/blog-ai/api";
import { cn } from "@/lib/cn";
import { confirmToast, toast } from "@/lib/toast";

type Row = {
  id: string;
  title: string;
  topic: string;
  slug: string | null;
  primaryKeyword: string;
  actualWordCount: number | null;
  targetWordCount: number;
  updatedAt: string;
  qaVerdict: string | null;
};

export default function ReadyToPublishPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [published, setPublished] = useState<Record<string, string>>({});
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    fetch("/api/admin/blog/ai/list?status=NEEDS_REVIEW&limit=100")
      .then((res) => res.json())
      .then((body) => {
        if (ignore) return;
        const list: Row[] = body.drafts ?? [];
        // QA-passed first, then most recently updated.
        list.sort((a, b) => {
          const ar = a.qaVerdict === "READY_TO_PUBLISH" ? 0 : 1;
          const br = b.qaVerdict === "READY_TO_PUBLISH" ? 0 : 1;
          return ar - br || b.updatedAt.localeCompare(a.updatedAt);
        });
        setRows(list);
      })
      .catch(() => {
        if (!ignore) setRows([]);
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  async function publish(id: string) {
    const ok = await confirmToast("Publish this post now?", {
      description: "It goes live with no further edits.",
      confirmLabel: "Publish",
    });
    if (!ok) return;
    setPublishingId(id);
    try {
      const res = await blogAiApi.approve({ blogPostId: id });
      setPublished((prev) => ({ ...prev, [id]: res.liveUrl }));
      setRows((prev) => prev?.filter((r) => r.id !== id) ?? null);
      toast.success("Post published", {
        description: res.liveUrl,
        action: { label: "View", onClick: () => window.open(res.liveUrl, "_blank", "noopener") },
      });
    } catch (e) {
      toast.error(`Publish failed: ${(e as Error).message}`);
    } finally {
      setPublishingId(null);
    }
  }

  const publishedList = Object.entries(published);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Ready to Publish"
        description="Fully generated drafts (outline → draft → QA done) waiting for a human to push them live. Review, or publish in one click."
        action={
          <Button href="/admin/blog/ai" variant="secondary-outline" size="sm">
            All AI drafts
          </Button>
        }
      />

      {publishedList.length > 0 ? (
        <div className="rounded-xl border border-lime/40 bg-lime-soft/50 px-4 py-3 text-sm">
          <p className="mb-1 flex items-center gap-1.5 font-semibold text-ink">
            <CheckCircle2 className="h-4 w-4 text-lime-deep" aria-hidden /> Published this session
          </p>
          <ul className="flex flex-col gap-0.5">
            {publishedList.map(([id, url]) => (
              <li key={id}>
                <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-lime-deep hover:underline">
                  {url} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {rows === null ? (
        <SkeletonTable rows={4} cols={5} />
      ) : rows.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Primary keyword</th>
                <th className="px-4 py-3 font-medium">Words</th>
                <th className="px-4 py-3 font-medium">QA</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const ready = r.qaVerdict === "READY_TO_PUBLISH";
                return (
                  <tr key={r.id} className="border-b border-border last:border-0 hover:bg-surface/50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/blog/ai/${r.id}`} className="font-medium text-ink hover:underline">
                        {r.title || r.topic}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted">{r.primaryKeyword}</td>
                    <td className="px-4 py-3 text-muted">
                      {r.actualWordCount ?? "—"}
                      <span className="text-muted-2"> / {r.targetWordCount}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
                          ready ? "bg-lime-soft text-ink" : "bg-warning-soft text-warning",
                        )}
                      >
                        {ready ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                        )}
                        {ready ? "Ready" : r.qaVerdict ? "Needs revision" : "No QA"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button href={`/admin/blog/ai/${r.id}`} size="sm" variant="secondary-outline">
                          Review
                        </Button>
                        <Button
                          onClick={() => publish(r.id)}
                          disabled={publishingId === r.id}
                          size="sm"
                          variant={ready ? "primary-lime" : "secondary-outline"}
                          className="gap-1.5"
                        >
                          <Rocket className="h-3.5 w-3.5" aria-hidden />
                          {publishingId === r.id ? "Publishing…" : "Publish"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Rocket}
          title="Nothing waiting to publish"
          description="Generated drafts land here once their outline, draft, and QA are done. Queue topics and generate them from the AI Blog page."
          action={
            <Button href="/admin/blog/ai" variant="primary-lime">
              Go to AI Blog
            </Button>
          }
        />
      )}

      {rows && rows.length > 0 ? (
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="self-start text-xs font-medium text-lime-deep hover:underline"
        >
          Refresh
        </button>
      ) : null}
    </div>
  );
}
