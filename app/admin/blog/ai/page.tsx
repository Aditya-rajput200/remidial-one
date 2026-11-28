"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, Plus, Trash2, Bot, PencilLine, ListPlus, Wand2, AlertTriangle, Clock, CalendarClock, Rocket } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { AiBlogStatusBadge } from "@/components/admin/blog-ai/AiBlogStatusBadge";
import { BulkAddPanel } from "@/components/admin/blog-ai/BulkAddPanel";
import { blogAiApi } from "@/components/admin/blog-ai/api";
import { isQueued } from "@/lib/blog-ai/statusMeta";
import { cn } from "@/lib/cn";
import { confirmToast, toast, toastError, toastResponseError } from "@/lib/toast";

type Row = {
  id: string;
  title: string;
  slug: string | null;
  topic: string;
  primaryKeyword: string;
  category: string;
  status: "QUEUED" | "GENERATING" | "GENERATION_FAILED" | "DRAFT" | "OUTLINE_READY" | "NEEDS_REVIEW" | "PUBLISHED" | "REJECTED";
  generationError: string | null;
  actualWordCount: number | null;
  targetWordCount: number;
  authorType: "AI" | "HUMAN_EDITED";
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  reviewDueAt: string | null;
  autoApproved: boolean;
  qaVerdict: string | null;
};

const FRESHNESS = "__freshness__";
const READY = "__ready__";

const FILTERS: { label: string; value: string | null }[] = [
  { label: "All", value: null },
  { label: "Queued", value: "QUEUED" },
  { label: "Outline ready", value: "OUTLINE_READY" },
  { label: "Ready to publish", value: READY },
  { label: "Needs review", value: "NEEDS_REVIEW" },
  { label: "Published", value: "PUBLISHED" },
  { label: "Needs freshness check", value: FRESHNESS },
  { label: "Failed", value: "GENERATION_FAILED" },
  { label: "Rejected", value: "REJECTED" },
];

function fmtDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString() : "—";
}

const PAGE_SIZE = 25;

export default function AiBlogListPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showBulk, setShowBulk] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [generatingIds, setGeneratingIds] = useState<string[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [togglingAuto, setTogglingAuto] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [knownCategories, setKnownCategories] = useState<string[]>([]);

  function listUrl(offset: number) {
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    if (filter === FRESHNESS) params.set("freshness", "due");
    else if (filter === READY) params.set("ready", "1");
    else if (filter) params.set("status", filter);
    if (categoryFilter) params.set("category", categoryFilter);
    return `/api/admin/blog/ai/list?${params}`;
  }

  // Page 1 — replaces the list. Refires on filter / category / reload change.
  useEffect(() => {
    let ignore = false;
    fetch(listUrl(0))
      .then((res) => res.json())
      .then((body) => {
        if (ignore) return;
        setRows(body.drafts ?? []);
        setTotal(body.total ?? 0);
        if (Array.isArray(body.categories)) setKnownCategories(body.categories);
      })
      .catch(() => {
        if (!ignore) {
          setRows([]);
          setTotal(0);
        }
      });
    return () => {
      ignore = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, categoryFilter, reloadKey]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const body = await fetch(listUrl(rows?.length ?? 0)).then((res) => res.json());
      setRows((prev) => [...(prev ?? []), ...(body.drafts ?? [])]);
      setTotal(body.total ?? total);
    } catch {
      /* leave the list as-is on failure */
    } finally {
      setLoadingMore(false);
    }
  }

  const queuedRows = (rows ?? []).filter((r) => r.status === "QUEUED" || r.status === "GENERATION_FAILED");
  const autoCount = (rows ?? []).filter((r) => r.status === "QUEUED" && r.autoApproved).length;

  function patchRow(id: string, patch: Partial<Row>) {
    setRows((prev) => prev?.map((r) => (r.id === id ? { ...r, ...patch } : r)) ?? null);
  }

  async function toggleAuto(id: string, next: boolean) {
    setTogglingAuto(id);
    patchRow(id, { autoApproved: next });
    try {
      await blogAiApi.setAutoApprove(id, next);
    } catch (e) {
      patchRow(id, { autoApproved: !next }); // revert on failure
      toastError(e, "Couldn't update auto-generation for this topic.");
    } finally {
      setTogglingAuto(null);
    }
  }

  async function changeCategory(id: string, current: string) {
    const next = window.prompt("Move to category:", current)?.trim();
    if (!next || next === current) return;
    const prev = current;
    patchRow(id, { category: next });
    setKnownCategories((c) => (c.includes(next) ? c : [...c, next].sort()));
    try {
      await blogAiApi.setCategory(id, next);
      toast.success(`Moved to "${next}"`);
    } catch (e) {
      patchRow(id, { category: prev });
      toastError(e, "Couldn't change the category.");
    }
  }

  async function runAutoNow() {
    setAutoRunning(true);
    try {
      const res = await blogAiApi.runAutoBatch(1);
      if (res.generated > 0) {
        toast.success(`Generated ${res.generated} draft`, {
          description: `Check "Needs review". ${res.remaining} topic${res.remaining === 1 ? "" : "s"} still queued.`,
        });
      } else {
        toast.info("Nothing generated", {
          description: `${res.remaining} approved topic${res.remaining === 1 ? "" : "s"} queued, ${res.failed} failed.`,
        });
      }
      setReloadKey((k) => k + 1);
    } catch (e) {
      toast.error(`Auto-generation failed: ${(e as Error).message}`);
    } finally {
      setAutoRunning(false);
    }
  }

  async function generateOne(id: string): Promise<"ok" | "rate_limited" | "error"> {
    setGeneratingIds((prev) => [...prev, id]);
    patchRow(id, { status: "GENERATING", generationError: null });
    try {
      const { draft } = await blogAiApi.generateQueuedOutline(id);
      patchRow(id, { status: draft.status, title: draft.title, generationError: draft.generationError });
      return "ok";
    } catch (e) {
      const msg = (e as Error).message;
      patchRow(id, { status: "GENERATION_FAILED", generationError: msg });
      return /limit/i.test(msg) ? "rate_limited" : "error";
    } finally {
      setGeneratingIds((prev) => prev.filter((x) => x !== id));
    }
  }

  async function runBatch() {
    setBatchRunning(true);
    const targets = queuedRows.map((r) => r.id);
    let done = 0;
    let succeeded = 0;
    let rateLimited = false;
    for (const id of targets) {
      const outcome = await generateOne(id);
      done += 1;
      if (outcome === "ok") succeeded += 1;
      if (outcome === "rate_limited") {
        rateLimited = true;
        toast.warning(`Stopped after ${done}`, { description: "Hourly AI generation limit reached. Resume later." });
        break;
      }
    }
    setBatchRunning(false);
    if (!rateLimited && targets.length > 0) {
      const failed = done - succeeded;
      if (failed === 0) toast.success(`Generated ${succeeded} outline${succeeded === 1 ? "" : "s"}`);
      else
        toast.warning(`Generated ${succeeded} of ${done} outlines`, {
          description: `${failed} failed — see the rows marked as failed.`,
        });
    }
  }

  async function handleDelete(id: string) {
    const ok = await confirmToast("Delete this row?", {
      description: "A published post stays live; only the draft record is removed.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    setDeletingId(id);
    const res = await fetch(`/api/admin/blog/ai/${id}`, { method: "DELETE" });
    setDeletingId(null);
    if (res.ok) {
      setRows((prev) => prev?.filter((r) => r.id !== id) ?? null);
      setTotal((t) => Math.max(0, t - 1));
      toast.success("Row deleted");
    } else {
      await toastResponseError(res, "Could not delete this row.");
    }
  }

  const [publishingId, setPublishingId] = useState<string | null>(null);

  async function publishOne(id: string) {
    const ok = await confirmToast("Publish this post now?", {
      description: "It goes live with no further edits.",
      confirmLabel: "Publish",
    });
    if (!ok) return;
    setPublishingId(id);
    try {
      const res = await blogAiApi.approve({ blogPostId: id });
      patchRow(id, { status: "PUBLISHED", publishedAt: new Date().toISOString(), slug: res.draft.slug });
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="AI blog"
        description="Queue topics in bulk, generate SEO posts through an outline → draft → QA pipeline, then publish after a human check."
        action={
          <div className="flex gap-2">
            <Button onClick={() => setShowBulk((v) => !v)} variant="secondary-outline" className="gap-1.5">
              <ListPlus className="h-4 w-4" aria-hidden />
              Bulk-add topics
            </Button>
            <Button href="/admin/blog/ai/new" variant="primary-lime" className="gap-1.5">
              <Plus className="h-4 w-4" aria-hidden />
              New blog post
            </Button>
          </div>
        }
      />

      {showBulk ? (
        <BulkAddPanel
          onClose={() => setShowBulk(false)}
          onQueued={() => {
            // BulkAddPanel already toasts "N topics queued".
            setShowBulk(false);
            setFilter(null);
            setRows(null);
            setReloadKey((k) => k + 1);
          }}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm">
        <span className="inline-flex items-center gap-2 text-muted">
          <CalendarClock className="h-4 w-4 text-lime-deep" aria-hidden />
          {autoCount > 0 ? (
            <>
              <span className="font-medium text-ink">{autoCount}</span> topic{autoCount === 1 ? "" : "s"} auto-generate
              daily at 7&nbsp;AM (outline → draft → QA, left ready for review)
            </>
          ) : (
            <>
              No topics set to auto-generate. Tick <span className="font-medium text-ink">Auto</span> on a queued row to
              add it to the 7&nbsp;AM run.
            </>
          )}
        </span>
        <Button onClick={runAutoNow} disabled={autoRunning} size="sm" variant="secondary-outline" className="gap-1.5">
          <Clock className={cn("h-4 w-4", autoRunning && "animate-spin")} aria-hidden />
          {autoRunning ? "Running…" : "Run auto-gen now"}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.label}
            type="button"
            onClick={() => {
              setRows(null);
              setFilter(f.value);
            }}
            className={cn(
              "rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
              filter === f.value ? "bg-ink text-white" : "bg-surface text-muted hover:text-ink",
            )}
          >
            {f.label}
          </button>
        ))}
        <select
          value={categoryFilter}
          onChange={(e) => {
            setRows(null);
            setCategoryFilter(e.target.value);
          }}
          className="rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-medium text-muted"
          aria-label="Filter by category"
        >
          <option value="">All categories</option>
          {knownCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        {queuedRows.length > 0 ? (
          <Button
            onClick={runBatch}
            disabled={batchRunning}
            size="sm"
            variant="primary-lime"
            className="ml-auto gap-1.5"
          >
            <Wand2 className={cn("h-4 w-4", batchRunning && "animate-pulse")} aria-hidden />
            {batchRunning ? "Generating…" : `Generate all queued (${queuedRows.length})`}
          </Button>
        ) : null}
      </div>

      {rows === null ? (
        <SkeletonTable rows={5} cols={6} />
      ) : rows.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                <th className="px-4 py-3 font-medium">Title / topic</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Primary keyword</th>
                <th className="px-4 py-3 font-medium">Words</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium">Published</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const queued = r.status === "QUEUED" || r.status === "GENERATION_FAILED";
                const generating = r.status === "GENERATING" || generatingIds.includes(r.id);
                const showGroupHeader = !categoryFilter && (i === 0 || rows[i - 1].category !== r.category);
                return (
                  <Fragment key={r.id}>
                    {showGroupHeader ? (
                      <tr className="border-b border-border bg-surface/60">
                        <td colSpan={7} className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-2">
                          {r.category}
                        </td>
                      </tr>
                    ) : null}
                    <tr className="border-b border-border last:border-0 hover:bg-surface/50">
                    <td className="px-4 py-3">
                      {isQueued(r.status) ? (
                        <span className="font-medium text-ink">{r.title || r.topic}</span>
                      ) : (
                        <Link href={`/admin/blog/ai/${r.id}`} className="font-medium text-ink hover:underline">
                          {r.title || r.topic}
                        </Link>
                      )}
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <button
                          type="button"
                          onClick={() => changeCategory(r.id, r.category)}
                          className="rounded bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted-2 hover:text-ink"
                          title="Change category"
                        >
                          {r.category}
                        </button>
                        {r.authorType === "HUMAN_EDITED" ? (
                          <PencilLine className="h-3 w-3" aria-hidden />
                        ) : (
                          <Bot className="h-3 w-3" aria-hidden />
                        )}
                        {r.authorType === "HUMAN_EDITED" ? "Human-edited" : "AI"}
                        {r.qaVerdict ? (
                          <span
                            className={cn(
                              "ml-1",
                              r.qaVerdict === "READY_TO_PUBLISH" ? "text-lime-deep" : "text-warning",
                            )}
                          >
                            · {r.qaVerdict === "READY_TO_PUBLISH" ? "QA: ready" : "QA: needs revision"}
                          </span>
                        ) : null}
                      </div>
                      {r.generationError ? (
                        <div className="mt-1 flex items-start gap-1 text-xs text-error">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                          {r.generationError}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <AiBlogStatusBadge status={generating ? "GENERATING" : r.status} />
                    </td>
                    <td className="px-4 py-3 text-muted">{r.primaryKeyword}</td>
                    <td className="px-4 py-3 text-muted">
                      {r.actualWordCount ?? "—"}
                      <span className="text-muted-2"> / {r.targetWordCount}</span>
                    </td>
                    <td className="px-4 py-3 text-muted">{fmtDate(r.createdAt)}</td>
                    <td className="px-4 py-3 text-muted">
                      {fmtDate(r.publishedAt)}
                      {r.reviewDueAt && new Date(r.reviewDueAt) <= new Date() ? (
                        <span className="ml-1 rounded bg-warning-soft px-1 text-[10px] font-medium text-warning">
                          review due
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {r.status === "QUEUED" || r.status === "GENERATION_FAILED" ? (
                          <label
                            className="inline-flex items-center gap-1 text-xs text-muted"
                            title="Include in the daily 7 AM auto-generation run"
                          >
                            <input
                              type="checkbox"
                              checked={r.autoApproved}
                              disabled={togglingAuto === r.id}
                              onChange={(e) => toggleAuto(r.id, e.target.checked)}
                            />
                            Auto
                          </label>
                        ) : null}
                        {queued ? (
                          <Button
                            onClick={() => generateOne(r.id)}
                            disabled={generating || batchRunning}
                            size="sm"
                            variant="primary-lime"
                            className="gap-1.5"
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden />
                            {generating ? "…" : r.status === "GENERATION_FAILED" ? "Retry" : "Generate"}
                          </Button>
                        ) : (
                          <Button href={`/admin/blog/ai/${r.id}`} size="sm" variant="secondary-outline">
                            {r.status === "PUBLISHED" || r.status === "NEEDS_REVIEW" ? "Edit" : "Open"}
                          </Button>
                        )}
                        {r.status === "NEEDS_REVIEW" ? (
                          <Button
                            onClick={() => publishOne(r.id)}
                            disabled={publishingId === r.id}
                            size="sm"
                            variant="primary-lime"
                            className="gap-1.5"
                          >
                            <Rocket className="h-3.5 w-3.5" aria-hidden />
                            {publishingId === r.id ? "…" : "Publish"}
                          </Button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleDelete(r.id)}
                          disabled={deletingId === r.id}
                          aria-label="Delete row"
                          className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-error/10 hover:text-error disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                    </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted">
            <span>
              Showing {rows.length} of {total}
            </span>
            {rows.length < total ? (
              <Button
                onClick={loadMore}
                disabled={loadingMore}
                size="sm"
                variant="secondary-outline"
              >
                {loadingMore ? "Loading…" : `Load ${Math.min(PAGE_SIZE, total - rows.length)} more`}
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <EmptyState
          icon={Sparkles}
          title="No AI drafts yet"
          description="Add topics one at a time or in bulk — you'll approve each outline and review the draft before anything publishes."
          action={
            <div className="flex gap-2">
              <Button onClick={() => setShowBulk(true)} variant="secondary-outline">
                Bulk-add topics
              </Button>
              <Button href="/admin/blog/ai/new" variant="primary-lime">
                New blog post
              </Button>
            </div>
          }
        />
      )}
    </div>
  );
}
