"use client";

import { useState } from "react";
import { Sparkles, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { blogAiApi } from "./api";
import type { SerializedDraft } from "./api";
import { SEARCH_INTENT_LABELS } from "@/lib/blog-ai/statusMeta";
import { toast } from "@/lib/toast";

// Shown by the wizard for a bulk-queued row that has no outline yet. Running
// the outline promotes it to OUTLINE_READY and the wizard advances to step 2.
export function QueuedPanel({
  draft,
  onOutlineReady,
}: {
  draft: SerializedDraft;
  onOutlineReady: (draft: SerializedDraft) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(draft.generationError);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const { draft: updated } = await blogAiApi.generateQueuedOutline(draft.id);
      // Failures stay inline (they persist on the draft as generationError);
      // success gets a toast as the panel swaps to the outline review.
      if (updated.status === "OUTLINE_READY") {
        toast.success("Outline ready for review");
        onOutlineReady(updated);
      } else setError(updated.generationError || "Generation did not complete.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">Queued topic</h3>
        <p className="text-xs text-muted">Generate the outline to start the review pipeline.</p>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted-2">Topic</dt>
          <dd className="text-ink">{draft.topic}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted-2">Primary keyword</dt>
          <dd className="text-ink">{draft.primaryKeyword}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted-2">Secondary keywords</dt>
          <dd className="text-muted">{draft.secondaryKeywords.join(", ") || "—"}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted-2">Target / intent</dt>
          <dd className="text-muted">
            {draft.targetWordCount} words · {SEARCH_INTENT_LABELS[draft.searchIntent] ?? draft.searchIntent}
          </dd>
        </div>
      </dl>

      {error ? (
        <p className="flex items-start gap-1.5 rounded-xl bg-error-soft px-4 py-3 text-sm font-medium text-error" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="button" variant="primary-lime" onClick={run} disabled={busy} className="gap-2">
          <Sparkles className="h-4 w-4" aria-hidden />
          {busy ? "Generating outline…" : draft.status === "GENERATION_FAILED" ? "Retry outline" : "Generate outline"}
        </Button>
      </div>
    </Card>
  );
}
