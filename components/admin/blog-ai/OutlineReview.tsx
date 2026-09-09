"use client";

import { useMemo, useState } from "react";
import { Sparkles, RefreshCw, Plus, Trash2, Info, Link2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/cn";
import { blogAiApi } from "./api";
import type { SerializedDraft, ApprovedOutline, DraftResponse } from "./api";

type OutlineHeading = ApprovedOutline["outline"][number];
type FactRow = { fact: string; sourceUrl: string; prompt: string; hint: string };

const FLAG_LABELS: { key: "needsQuickSummaryTable" | "needsComparisonTable" | "needsStepByStep"; label: string }[] = [
  { key: "needsQuickSummaryTable", label: "Quick Summary table" },
  { key: "needsComparisonTable", label: "Comparison / reference table" },
  { key: "needsStepByStep", label: "Step-by-step section" },
];

export function OutlineReview({
  draft,
  onDraftGenerated,
  onDraftUpdated,
}: {
  draft: SerializedDraft;
  onDraftGenerated: (res: DraftResponse) => void;
  onDraftUpdated: (draft: SerializedDraft) => void;
}) {
  const initial = draft.outline as ApprovedOutline;
  const factsNeeded = useMemo(() => initial.factsNeeded ?? [], [initial]);

  const [titleOptions] = useState<string[]>(initial.titleOptions);
  const [chosenTitle, setChosenTitle] = useState<string>(draft.title || initial.titleOptions[0] || "");
  const [metaDescription, setMetaDescription] = useState<string>(
    draft.metaDescription || initial.metaDescription || "",
  );
  const [headings, setHeadings] = useState<OutlineHeading[]>(initial.outline);

  const [flags, setFlags] = useState({
    needsQuickSummaryTable: initial.structureFlags?.needsQuickSummaryTable ?? true,
    needsComparisonTable: initial.structureFlags?.needsComparisonTable ?? true,
    needsStepByStep: initial.structureFlags?.needsStepByStep ?? true,
  });

  const [facts, setFacts] = useState<FactRow[]>(() => {
    const existing = draft.sourcedFacts ?? [];
    if (existing.length) {
      return existing.map((f, i) => ({
        fact: f.fact,
        sourceUrl: f.sourceUrl ?? "",
        prompt: factsNeeded[i]?.description ?? "",
        hint: factsNeeded[i]?.sourceHint ?? "",
      }));
    }
    return factsNeeded.map((fn) => ({ fact: "", sourceUrl: "", prompt: fn.description, hint: fn.sourceHint ?? "" }));
  });

  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState<"draft" | "regen" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const metaLen = metaDescription.trim().length;
  const metaOk = metaLen >= 150 && metaLen <= 160;

  const approvedOutline: ApprovedOutline = useMemo(
    () => ({
      titleOptions,
      metaDescription: metaDescription.trim(),
      outline: headings.map((h) => ({
        heading: h.heading.trim(),
        level: h.level,
        bullets: h.bullets.map((b) => b.trim()).filter(Boolean),
      })),
      faqQuestions: initial.faqQuestions ?? [],
      internalLinkSuggestions: initial.internalLinkSuggestions ?? [],
      factsNeeded,
      structureFlags: flags,
    }),
    [titleOptions, metaDescription, headings, initial, factsNeeded, flags],
  );

  function updateHeading(idx: number, patch: Partial<OutlineHeading>) {
    setHeadings((prev) => prev.map((h, i) => (i === idx ? { ...h, ...patch } : h)));
  }
  function updateBullet(hIdx: number, bIdx: number, value: string) {
    setHeadings((prev) =>
      prev.map((h, i) => (i === hIdx ? { ...h, bullets: h.bullets.map((b, j) => (j === bIdx ? value : b)) } : h)),
    );
  }
  function updateFact(i: number, patch: Partial<FactRow>) {
    setFacts((prev) => prev.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  }

  async function handleApprove() {
    setError(null);
    setBusy("draft");
    try {
      const sourcedFacts = facts
        .filter((f) => f.fact.trim())
        .map((f) => (f.sourceUrl.trim() ? { fact: f.fact.trim(), sourceUrl: f.sourceUrl.trim() } : { fact: f.fact.trim() }));
      const res = await blogAiApi.generateDraft({
        blogPostId: draft.id,
        approvedOutline,
        chosenTitle: chosenTitle.trim() || approvedOutline.titleOptions[0],
        sourcedFacts,
      });
      onDraftGenerated(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function handleRegenerate() {
    setError(null);
    setBusy("regen");
    try {
      const { draft: updated } = await blogAiApi.regenerate({
        blogPostId: draft.id,
        stage: "outline",
        feedback: feedback.trim() || undefined,
      });
      onDraftUpdated(updated);
      setFeedback("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Titles */}
      <Card className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-ink">Choose a title</h3>
        <div className="flex flex-col gap-2">
          {titleOptions.map((opt) => {
            const selected = chosenTitle === opt;
            return (
              <label
                key={opt}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors",
                  selected ? "border-lime bg-lime-soft/50" : "border-border hover:border-ink/20",
                )}
              >
                <input
                  type="radio"
                  name="chosenTitle"
                  checked={selected}
                  onChange={() => setChosenTitle(opt)}
                  className="mt-0.5"
                />
                <span className="flex-1">
                  <span className="text-ink">{opt}</span>
                  <span className={cn("ml-2 text-xs", opt.length <= 60 ? "text-muted-2" : "text-warning")}>
                    {opt.length} chars
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        <Input
          value={chosenTitle}
          onChange={(e) => setChosenTitle(e.target.value)}
          aria-label="Edit chosen title"
          className="mt-1"
        />
      </Card>

      {/* Meta description */}
      <Card className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">Meta description</h3>
          <span
            className={cn(
              "text-xs font-medium",
              metaOk ? "text-lime-deep" : metaLen > 160 ? "text-error" : "text-muted",
            )}
          >
            {metaLen} / 150–160
          </span>
        </div>
        <Textarea
          value={metaDescription}
          onChange={(e) => setMetaDescription(e.target.value)}
          className="min-h-20"
        />
      </Card>

      {/* Structure flags */}
      <Card className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-ink">Optional blocks</h3>
        <p className="text-xs text-muted">
          The outline model decided which of these this topic earns. Untick anything that would be padding.
        </p>
        <div className="mt-1 flex flex-wrap gap-4">
          {FLAG_LABELS.map(({ key, label }) => (
            <label key={key} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={flags[key]}
                onChange={(e) => setFlags((prev) => ({ ...prev, [key]: e.target.checked }))}
              />
              {label}
            </label>
          ))}
        </div>
      </Card>

      {/* Outline tree */}
      <Card className="flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-ink">Outline</h3>
        <div className="flex flex-col gap-4">
          {headings.map((h, hIdx) => (
            <div key={hIdx} className="rounded-xl border border-border p-3">
              <div className="flex items-center gap-2">
                <select
                  value={h.level}
                  onChange={(e) => updateHeading(hIdx, { level: e.target.value as OutlineHeading["level"] })}
                  className="h-9 rounded-lg border border-border bg-white px-2 text-xs text-muted"
                >
                  <option value="h2">H2</option>
                  <option value="h3">H3</option>
                  <option value="h4">H4</option>
                </select>
                <Input
                  value={h.heading}
                  onChange={(e) => updateHeading(hIdx, { heading: e.target.value })}
                  className="h-9 flex-1 font-medium"
                />
                <button
                  type="button"
                  onClick={() => setHeadings((prev) => prev.filter((_, i) => i !== hIdx))}
                  aria-label="Remove section"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-error/10 hover:text-error"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
              <ul className="mt-2 flex flex-col gap-1.5 pl-1">
                {h.bullets.map((b, bIdx) => (
                  <li key={bIdx} className="flex items-center gap-2">
                    <span className="text-muted-2">•</span>
                    <Input
                      value={b}
                      onChange={(e) => updateBullet(hIdx, bIdx, e.target.value)}
                      className="h-9 flex-1 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateHeading(hIdx, { bullets: h.bullets.filter((_, j) => j !== bIdx) })
                      }
                      aria-label="Remove bullet"
                      className="text-muted hover:text-error"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => updateHeading(hIdx, { bullets: [...h.bullets, ""] })}
                    className="inline-flex items-center gap-1 text-xs font-medium text-lime-deep hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden /> Add bullet
                  </button>
                </li>
              </ul>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setHeadings((prev) => [...prev, { heading: "", level: "h2", bullets: [""] }])}
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-lime-deep hover:underline"
          >
            <Plus className="h-4 w-4" aria-hidden /> Add section
          </button>
        </div>
      </Card>

      {/* FAQ + internal links (read-only reference) */}
      {(initial.faqQuestions?.length || initial.internalLinkSuggestions?.length) ? (
        <Card className="flex flex-col gap-3 text-sm">
          {initial.faqQuestions?.length ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold text-ink">Planned FAQ questions</h3>
              <ul className="list-disc pl-5 text-muted">
                {initial.faqQuestions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {initial.internalLinkSuggestions?.length ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold text-ink">Planned internal links</h3>
              <ul className="list-disc pl-5 text-muted">
                {initial.internalLinkSuggestions.map((l, i) => (
                  <li key={i}>
                    <span className="text-ink">{l.anchorText}</span> → {l.targetType}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      ) : null}

      {/* Sourced facts */}
      <Card className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-lime-deep" aria-hidden />
          <div>
            <h3 className="text-sm font-semibold text-ink">Sourced facts</h3>
            <p className="text-xs text-muted">
              Paste in real data the writer should use — numbers, prices, dates, quotes, specifics about us. Add a{" "}
              <strong className="text-ink">source URL</strong> so it can be verified and shown in a Sources list.
              <strong className="text-ink"> Anything not supplied here is written around or left out, never invented.</strong>
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {facts.map((f, i) => (
            <div key={i} className="flex flex-col gap-1 rounded-xl border border-border p-3">
              {f.prompt ? (
                <label className="text-xs font-medium text-muted-2">
                  {f.prompt}
                  {f.hint ? <span className="font-normal text-muted"> — check: {f.hint}</span> : null}
                </label>
              ) : null}
              <div className="flex items-start gap-2">
                <Textarea
                  value={f.fact}
                  onChange={(e) => updateFact(i, { fact: e.target.value })}
                  placeholder="Type the real fact here, or leave blank to omit it"
                  className="min-h-14 flex-1 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setFacts((prev) => prev.filter((_, j) => j !== i))}
                  aria-label="Remove fact"
                  className="mt-2 text-muted hover:text-error"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-2" aria-hidden />
                <Input
                  value={f.sourceUrl}
                  onChange={(e) => updateFact(i, { sourceUrl: e.target.value })}
                  placeholder="https://source-url.example (optional but recommended)"
                  className="h-9 flex-1 text-xs"
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setFacts((prev) => [...prev, { fact: "", sourceUrl: "", prompt: "", hint: "" }])}
            className="inline-flex w-fit items-center gap-1 text-xs font-medium text-lime-deep hover:underline"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden /> Add a fact
          </button>
        </div>
      </Card>

      {error ? (
        <p className="rounded-xl bg-error-soft px-4 py-3 text-sm font-medium text-error" role="alert">
          {error}
        </p>
      ) : null}

      {/* Actions */}
      <Card className="flex flex-col gap-3">
        <label htmlFor="outline-feedback" className="text-sm font-medium text-ink">
          Regenerate the outline with feedback (optional)
        </label>
        <Textarea
          id="outline-feedback"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="e.g. Add a section on choosing between group and 1-to-1 classes; drop the history angle."
          className="min-h-16"
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="secondary-outline"
            onClick={handleRegenerate}
            disabled={busy !== null}
            className="gap-2"
          >
            <RefreshCw className={cn("h-4 w-4", busy === "regen" && "animate-spin")} aria-hidden />
            {busy === "regen" ? "Regenerating…" : "Regenerate outline"}
          </Button>
          <Button
            type="button"
            variant="primary-lime"
            onClick={handleApprove}
            disabled={busy !== null || !chosenTitle.trim()}
            className="gap-2"
          >
            <Sparkles className="h-4 w-4" aria-hidden />
            {busy === "draft" ? "Writing draft…" : "Approve outline & write draft"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
