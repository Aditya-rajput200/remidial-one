"use client";

import { useState } from "react";
import { RefreshCw, ShieldCheck, X, Rocket, ExternalLink, CheckCircle2, Save, Pencil } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/cn";
import { DraftMarkdownPane, type FocusRequest } from "./DraftMarkdownPane";
import { QaReportPanel } from "./QaReportPanel";
import { CoverImagePanel } from "./CoverImagePanel";
import { blogAiApi } from "./api";
import type { SerializedDraft, QaReport, DraftResponse } from "./api";

export function DraftReview({
  draft,
  qaReport,
  onDraftUpdated,
  onQaReport,
}: {
  draft: SerializedDraft;
  qaReport: QaReport | null;
  onDraftUpdated: (draft: SerializedDraft) => void;
  onQaReport: (res: DraftResponse) => void;
}) {
  const [markdown, setMarkdown] = useState(draft.content ?? "");
  const [rawMode, setRawMode] = useState(false);
  const [title, setTitle] = useState(draft.title);
  const [metaDescription, setMetaDescription] = useState(draft.metaDescription ?? "");
  const [focusRequest, setFocusRequest] = useState<FocusRequest>(null);

  const [feedback, setFeedback] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [busy, setBusy] = useState<"qa" | "regen" | "reject" | "approve" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [published, setPublished] = useState<{ liveUrl: string; indexNow: string; wasUpdate: boolean } | null>(null);

  // A live post opens straight into the editor so wording/word count can be
  // updated; re-publishing updates the existing BlogPost at the same slug.
  const isLive = draft.status === "PUBLISHED";
  const liveUrl = draft.slug ? `/blog/${draft.slug}` : null;

  const dirty = markdown.trim() !== (draft.content ?? "").trim();
  const titleDirty = title.trim() !== draft.title;
  const metaDirty = metaDescription.trim() !== (draft.metaDescription ?? "");
  const anyDirty = dirty || titleDirty || metaDirty;
  const metaLen = metaDescription.trim().length;

  function focusFlag(text: string) {
    if (rawMode) setRawMode(false);
    setFocusRequest({ text, nonce: Date.now() });
  }

  async function reRunQa() {
    setBusy("qa");
    setError(null);
    try {
      const res = await blogAiApi.qaReview(draft.id, {
        content: dirty ? markdown : undefined,
        title: title.trim() !== draft.title ? title.trim() : undefined,
        metaDescription:
          metaDescription.trim() && metaDescription.trim() !== (draft.metaDescription ?? "")
            ? metaDescription.trim()
            : undefined,
      });
      onQaReport(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function regenerate() {
    setBusy("regen");
    setError(null);
    try {
      const res = await blogAiApi.regenerate({ blogPostId: draft.id, stage: "draft", feedback: feedback.trim() || undefined });
      setMarkdown(res.draft.content ?? "");
      setTitle(res.draft.title);
      setMetaDescription(res.draft.metaDescription ?? "");
      setFeedback("");
      onQaReport(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function reject() {
    setBusy("reject");
    setError(null);
    try {
      const { draft: updated } = await blogAiApi.reject(draft.id, rejectReason.trim() || undefined);
      onDraftUpdated(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function approve() {
    setBusy("approve");
    setError(null);
    try {
      const res = await blogAiApi.approve({
        blogPostId: draft.id,
        finalContent: dirty ? markdown : undefined,
        finalTitle: titleDirty ? title.trim() : undefined,
        finalMetaDescription: metaDirty ? metaDescription.trim() : undefined,
        internalLinks: draft.internalLinks ?? undefined,
      });
      onDraftUpdated(res.draft);
      setPublished({ liveUrl: res.liveUrl, indexNow: res.indexNow, wasUpdate: isLive });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (published) {
    return (
      <Card className="flex flex-col items-center gap-4 py-12 text-center">
        <CheckCircle2 className="h-12 w-12 text-lime-deep" aria-hidden />
        <div>
          <h3 className="text-xl font-semibold text-ink">{published.wasUpdate ? "Updated" : "Published"}</h3>
          <p className="mt-1 text-sm text-muted">
            {published.wasUpdate ? "The live post has been updated" : "The post is live"}. IndexNow:{" "}
            <span className="font-medium text-ink">{published.indexNow}</span>.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button href={published.liveUrl} target="_blank" rel="noopener noreferrer" variant="primary-lime" className="gap-1.5">
            View live post <ExternalLink className="h-4 w-4" aria-hidden />
          </Button>
          <Button type="button" variant="secondary-outline" onClick={() => setPublished(null)} className="gap-1.5">
            <Pencil className="h-4 w-4" aria-hidden /> Keep editing
          </Button>
          <Button href="/admin/blog/ai" variant="ghost">
            Back to list
          </Button>
        </div>
      </Card>
    );
  }

  const rejected = draft.status === "REJECTED";

  return (
    <div className="flex flex-col gap-5">
      {rejected ? (
        <p className="rounded-xl bg-surface px-4 py-3 text-sm text-muted">
          This draft was rejected{draft.rejectionReason ? `: ${draft.rejectionReason}` : "."} You can still regenerate it.
        </p>
      ) : null}

      {isLive ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-lime/40 bg-lime-soft/50 px-4 py-3 text-sm">
          <span className="text-ink">
            <span className="font-semibold">Live post.</span> Edit the text, title, or meta below and{" "}
            <span className="font-medium">Update published post</span> to push changes to the same URL.
          </span>
          {liveUrl ? (
            <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-lime-deep hover:underline">
              View live <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
        {/* Left: draft */}
        <div className="min-w-0">
          <DraftMarkdownPane
            markdown={markdown}
            onChange={setMarkdown}
            rawMode={rawMode}
            onToggleRawMode={setRawMode}
            qaReport={qaReport}
            focusRequest={focusRequest}
          />
        </div>

        {/* Right: QA + meta + actions */}
        <div className="flex flex-col gap-5 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
          <Card className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="final-title" className="text-xs font-medium text-muted-2">
                Title
              </label>
              <Input id="final-title" value={title} onChange={(e) => setTitle(e.target.value)} className="h-10" />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label htmlFor="final-meta" className="text-xs font-medium text-muted-2">
                  Meta description
                </label>
                <span
                  className={cn(
                    "text-[11px] font-medium",
                    metaLen >= 150 && metaLen <= 160 ? "text-lime-deep" : metaLen > 160 ? "text-error" : "text-muted",
                  )}
                >
                  {metaLen} / 150–160
                </span>
              </div>
              <Textarea
                id="final-meta"
                value={metaDescription}
                onChange={(e) => setMetaDescription(e.target.value)}
                className="min-h-16 text-sm"
              />
            </div>
          </Card>

          <CoverImagePanel draft={draft} onDraftUpdated={onDraftUpdated} />

          {qaReport ? (
            <Card>
              <QaReportPanel report={qaReport} targetWordCount={draft.targetWordCount} onFlagClick={focusFlag} />
            </Card>
          ) : (
            <Card className="text-sm text-muted">
              No QA report yet — run the QA check to scan this draft.
            </Card>
          )}

          {error ? (
            <p className="rounded-xl bg-error-soft px-4 py-3 text-sm font-medium text-error" role="alert">
              {error}
            </p>
          ) : null}

          {/* Action bar */}
          <Card className="flex flex-col gap-3">
            {!isLive ? (
              <Textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Feedback for a draft regeneration (optional)"
                className="min-h-14 text-sm"
                aria-label="Regeneration feedback"
              />
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="secondary-outline" onClick={reRunQa} disabled={busy !== null} className="gap-1.5">
                <ShieldCheck className={cn("h-4 w-4", busy === "qa" && "animate-pulse")} aria-hidden />
                {busy === "qa" ? "Checking…" : "Re-run QA"}
              </Button>
              {!isLive ? (
                <Button type="button" variant="secondary-outline" onClick={regenerate} disabled={busy !== null} className="gap-1.5">
                  <RefreshCw className={cn("h-4 w-4", busy === "regen" && "animate-spin")} aria-hidden />
                  {busy === "regen" ? "Writing…" : "Regenerate"}
                </Button>
              ) : (
                <Button
                  href={liveUrl ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="secondary-outline"
                  className="gap-1.5"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden /> View live
                </Button>
              )}
            </div>

            {showReject && !isLive ? (
              <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
                <Input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Reason (optional)"
                  className="h-10 text-sm"
                />
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowReject(false)}>
                    Cancel
                  </Button>
                  <Button type="button" size="sm" onClick={reject} disabled={busy !== null} className="gap-1.5 bg-error text-white hover:brightness-95">
                    <X className="h-4 w-4" aria-hidden />
                    Confirm reject
                  </Button>
                </div>
              </div>
            ) : isLive ? (
              <Button
                type="button"
                variant="primary-lime"
                onClick={approve}
                disabled={busy !== null || !anyDirty}
                className="gap-1.5"
              >
                <Save className="h-4 w-4" aria-hidden />
                {busy === "approve" ? "Updating…" : "Update published post"}
              </Button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="ghost" onClick={() => setShowReject(true)} disabled={busy !== null} className="text-error">
                  Reject
                </Button>
                <Button type="button" variant="primary-lime" onClick={approve} disabled={busy !== null} className="gap-1.5">
                  <Rocket className="h-4 w-4" aria-hidden />
                  {busy === "approve" ? "Publishing…" : "Approve & publish"}
                </Button>
              </div>
            )}
            {anyDirty ? (
              <p className="text-center text-[11px] text-muted-2">
                {isLive ? "Unsaved changes — click Update to push them live." : "Unsaved edits will be applied on publish."}
              </p>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}
