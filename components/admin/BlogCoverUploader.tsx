"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AlertTriangle, CheckCircle2, ImageUp, Loader2, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { MIN_COVER_WIDTH, coverTooSmallMessage, readImageSize } from "@/lib/blog/coverSize";

const ACCEPTED_TYPES = "image/png,image/jpeg,image/webp";

type Size = { width: number; height: number };

/** Natural size of an already-uploaded cover (the raw URL, not a next/image variant). */
function useRemoteImageSize(url: string | null): Size | null {
  const [size, setSize] = useState<{ url: string; size: Size } | null>(null);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (!cancelled) setSize({ url, size: { width: img.naturalWidth, height: img.naturalHeight } });
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);
  return size && size.url === url ? size.size : null;
}

export function BlogCoverUploader({
  coverImageUrl,
  onChange,
  uploadUrl = "/api/admin/blog/upload",
}: {
  coverImageUrl: string | null;
  onChange: (url: string | null) => void;
  /** Writer studio passes /api/writer/upload. */
  uploadUrl?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const coverSize = useRemoteImageSize(coverImageUrl);

  async function handleFile(file: File) {
    // Fast client-side check; the upload API enforces the same rule.
    const size = await readImageSize(file);
    if (size && size.width < MIN_COVER_WIDTH) {
      toast.error(coverTooSmallMessage(size.width));
      return;
    }

    setBusy(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("purpose", "cover");
    const response = await fetch(uploadUrl, { method: "POST", body: formData });
    const body = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      toast.error(body?.error ?? "Could not upload image. Please try again.");
      return;
    }
    onChange(body.url);
    toast.success("Cover image uploaded");
  }

  const discoverReady = coverSize ? coverSize.width >= MIN_COVER_WIDTH : null;

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-medium text-ink">Cover image</label>
      <div className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border-strong bg-surface">
        {coverImageUrl ? (
          <>
            <Image src={coverImageUrl} alt="" fill className="object-cover" />
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label="Remove cover image"
              className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-ink/70 text-white transition-colors hover:bg-ink"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex flex-col items-center gap-2 text-muted transition-colors hover:text-ink disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <ImageUp className="h-6 w-6" aria-hidden />}
            <span className="text-sm font-medium">Upload cover image</span>
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) handleFile(file);
          }}
        />
      </div>
      {coverImageUrl && coverSize ? (
        discoverReady ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted">
            <CheckCircle2 className="h-3.5 w-3.5 text-lime-ink" aria-hidden />
            Discover-ready · {coverSize.width}×{coverSize.height}px
          </p>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-xs text-warning">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            {coverSize.width}px wide — too small for Google Discover. Replace with an image at least {MIN_COVER_WIDTH}px wide.
          </p>
        )
      ) : !coverImageUrl ? (
        <p className="text-xs text-muted-2">At least {MIN_COVER_WIDTH}px wide (1600×900 works best). No text or logos in the image.</p>
      ) : null}
    </div>
  );
}
