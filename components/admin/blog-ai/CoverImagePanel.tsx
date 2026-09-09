"use client";

import { useRef, useState } from "react";
import { ImagePlus, RefreshCw, Trash2, ChevronDown, ChevronUp, Upload } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/cn";
import { blogAiApi } from "./api";
import type { SerializedDraft } from "./api";

export function CoverImagePanel({
  draft,
  onDraftUpdated,
}: {
  draft: SerializedDraft;
  onDraftUpdated: (draft: SerializedDraft) => void;
}) {
  const [prompt, setPrompt] = useState(draft.coverImagePrompt ?? "");
  const [showPrompt, setShowPrompt] = useState(false);
  const [busy, setBusy] = useState<"gen" | "upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const hasImage = Boolean(draft.coverImageUrl);

  async function generate() {
    setError(null);
    setBusy("gen");
    try {
      const { draft: updated } = await blogAiApi.generateCover(draft.id, prompt.trim() || undefined);
      onDraftUpdated(updated);
      setPrompt(updated.coverImagePrompt ?? prompt);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function upload(file: File) {
    setError(null);
    setBusy("upload");
    try {
      const { draft: updated } = await blogAiApi.uploadCover(draft.id, file);
      onDraftUpdated(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function remove() {
    setError(null);
    setBusy("remove");
    try {
      const { draft: updated } = await blogAiApi.removeCover(draft.id);
      onDraftUpdated(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          <ImagePlus className="h-4 w-4" aria-hidden /> Cover image
        </h3>
        {hasImage ? (
          <button
            type="button"
            onClick={remove}
            disabled={busy !== null}
            className="inline-flex items-center gap-1 text-xs text-muted hover:text-error disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
          </button>
        ) : null}
      </div>

      {hasImage ? (
        <div className="relative aspect-[3/2] w-full overflow-hidden rounded-xl border border-border bg-surface">
          {/* eslint-disable-next-line @next/next/no-img-element -- blob URL, no next/image loader config for it */}
          <img src={draft.coverImageUrl ?? ""} alt="" className="h-full w-full object-cover" />
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border-strong bg-surface px-4 py-6 text-center text-xs text-muted">
          No cover image yet. It’s optional — the post publishes fine without one.
        </p>
      )}

      <button
        type="button"
        onClick={() => setShowPrompt((v) => !v)}
        className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted hover:text-ink"
      >
        {showPrompt ? <ChevronUp className="h-3.5 w-3.5" aria-hidden /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden />}
        {showPrompt ? "Hide prompt" : "Edit image prompt"}
      </button>
      {showPrompt ? (
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Leave blank to auto-write a prompt from the title and topic."
          className="min-h-24 text-xs"
        />
      ) : null}

      {error ? (
        <p className="rounded-xl bg-error-soft px-3 py-2 text-xs font-medium text-error" role="alert">
          {error}
        </p>
      ) : null}

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
        }}
      />

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant={hasImage ? "secondary-outline" : "primary-lime"}
          onClick={generate}
          disabled={busy !== null}
          className="gap-1.5"
          size="sm"
        >
          {hasImage ? (
            <RefreshCw className={cn("h-4 w-4", busy === "gen" && "animate-spin")} aria-hidden />
          ) : (
            <ImagePlus className="h-4 w-4" aria-hidden />
          )}
          {busy === "gen" ? "Generating…" : hasImage ? "Regenerate" : "Generate"}
        </Button>
        <Button
          type="button"
          variant="secondary-outline"
          onClick={() => fileRef.current?.click()}
          disabled={busy !== null}
          className="gap-1.5"
          size="sm"
        >
          <Upload className="h-4 w-4" aria-hidden />
          {busy === "upload" ? "Uploading…" : hasImage ? "Replace" : "Upload"}
        </Button>
      </div>
      <p className="text-center text-[11px] text-muted-2">PNG, JPEG or WebP · 5MB max</p>
    </Card>
  );
}
