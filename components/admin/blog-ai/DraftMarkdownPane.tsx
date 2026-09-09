"use client";

import { useEffect, useMemo, useRef } from "react";
import { Eye, Code2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Textarea } from "@/components/ui/Textarea";
import { renderMarkdownPreview, highlightFlags } from "./renderMarkdown";
import type { QaReport } from "./api";

export type FocusRequest = { text: string; nonce: number } | null;

export function DraftMarkdownPane({
  markdown,
  onChange,
  rawMode,
  onToggleRawMode,
  qaReport,
  focusRequest,
}: {
  markdown: string;
  onChange: (next: string) => void;
  rawMode: boolean;
  onToggleRawMode: (raw: boolean) => void;
  qaReport: QaReport | null;
  focusRequest: FocusRequest;
}) {
  const renderedRef = useRef<HTMLDivElement>(null);

  const html = useMemo(() => {
    const base = renderMarkdownPreview(markdown);
    if (!qaReport) return base;
    const flags = [
      ...qaReport.unverifiedClaims.map((text) => ({ text, type: "unverified" as const })),
      ...(qaReport.complianceRiskClaims ?? []).map((text) => ({ text, type: "unverified" as const })),
      ...qaReport.genericPhrasing.map((text) => ({ text, type: "generic" as const })),
    ];
    return highlightFlags(base, flags);
  }, [markdown, qaReport]);

  // Scroll to / flash the flagged sentence when the QA panel requests it.
  useEffect(() => {
    if (!focusRequest || rawMode || !renderedRef.current) return;
    const marks = Array.from(renderedRef.current.querySelectorAll("mark"));
    const needle = focusRequest.text.trim().replace(/\s+/g, " ").slice(0, 40).toLowerCase();
    const target = marks.find((m) => (m.textContent ?? "").trim().replace(/\s+/g, " ").toLowerCase().includes(needle));
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.add("ring-2", "ring-ink", "ring-offset-2");
      const timer = setTimeout(() => target.classList.remove("ring-2", "ring-ink", "ring-offset-2"), 1600);
      return () => clearTimeout(timer);
    }
  }, [focusRequest, rawMode]);

  return (
    <div className="flex flex-col">
      <div className="mb-3 flex items-center justify-end gap-1 rounded-lg bg-surface p-1 text-sm">
        <button
          type="button"
          onClick={() => onToggleRawMode(false)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium",
            !rawMode ? "bg-white text-ink shadow-card" : "text-muted",
          )}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden /> Preview
        </button>
        <button
          type="button"
          onClick={() => onToggleRawMode(true)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium",
            rawMode ? "bg-white text-ink shadow-card" : "text-muted",
          )}
        >
          <Code2 className="h-3.5 w-3.5" aria-hidden /> Markdown
        </button>
      </div>

      {rawMode ? (
        <Textarea
          value={markdown}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-[70vh] font-mono text-[13px] leading-relaxed"
          spellCheck={false}
        />
      ) : (
        <div
          ref={renderedRef}
          className="prose-blog max-w-none rounded-2xl border border-border bg-white p-6"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}

      {!rawMode && qaReport ? (
        <p className="mt-3 flex flex-wrap gap-4 text-xs text-muted-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-error-soft ring-1 ring-error/30" /> Unverified claim
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-warning-soft ring-1 ring-warning/30" /> Generic phrasing
          </span>
        </p>
      ) : null}
    </div>
  );
}
