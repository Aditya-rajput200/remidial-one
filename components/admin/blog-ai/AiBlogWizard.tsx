"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { SetupForm } from "./SetupForm";
import { OutlineReview } from "./OutlineReview";
import { DraftReview } from "./DraftReview";
import { QueuedPanel } from "./QueuedPanel";
import { stepForStatus, isQueued } from "@/lib/blog-ai/statusMeta";
import type { SerializedDraft, QaReport, DraftResponse, SimilarPost } from "./api";

type BusinessContext = { businessName: string; industry: string; city: string; brandVoice: string };

const STEPS = ["Setup", "Outline", "Draft & QA"] as const;

export function AiBlogWizard({
  defaultBusinessContext,
  initialDraft,
}: {
  defaultBusinessContext: BusinessContext;
  initialDraft?: SerializedDraft;
}) {
  const [draft, setDraft] = useState<SerializedDraft | null>(initialDraft ?? null);
  const [qaReport, setQaReport] = useState<QaReport | null>(
    (initialDraft?.qaReport as QaReport | null) ?? null,
  );
  const [step, setStep] = useState<1 | 2 | 3>(initialDraft ? stepForStatus(initialDraft.status) : 1);
  const [notice, setNotice] = useState<string | null>(null);
  const [similarPosts, setSimilarPosts] = useState<SimilarPost[]>([]);

  function applyDraftResponse(res: DraftResponse, goToStep: 1 | 2 | 3) {
    setDraft(res.draft);
    setQaReport(res.qaReport ?? null);
    setNotice(res.qaWarning ?? null);
    setStep(goToStep);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Stepper */}
      <ol className="flex items-center gap-2 text-sm">
        {STEPS.map((label, i) => {
          const n = (i + 1) as 1 | 2 | 3;
          const done = step > n;
          const active = step === n;
          const reachable = draft !== null || n === 1;
          return (
            <li key={label} className="flex items-center gap-2">
              <button
                type="button"
                disabled={!reachable || n > step}
                onClick={() => reachable && n <= step && setStep(n)}
                className={cn(
                  "flex items-center gap-2 rounded-full px-3 py-1.5 font-medium transition-colors",
                  active && "bg-ink text-white",
                  done && "text-ink hover:bg-surface",
                  !active && !done && "text-muted-2",
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full text-xs",
                    active ? "bg-white text-ink" : done ? "bg-lime text-white" : "border border-border-strong",
                  )}
                >
                  {done ? <Check className="h-3 w-3" aria-hidden /> : n}
                </span>
                {label}
              </button>
              {i < STEPS.length - 1 ? <span className="text-muted-2">/</span> : null}
            </li>
          );
        })}
      </ol>

      {notice ? (
        <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning" role="status">
          {notice}
        </p>
      ) : null}

      {similarPosts.length > 0 && step === 2 ? (
        <div className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning" role="status">
          <p className="font-semibold">Possible near-duplicate of existing content:</p>
          <ul className="mt-1 list-disc pl-5">
            {similarPosts.map((s, i) => (
              <li key={i}>
                {s.slug && s.kind === "published" ? (
                  <a href={`/blog/${s.slug}`} target="_blank" rel="noopener noreferrer" className="underline">
                    {s.title}
                  </a>
                ) : (
                  s.title
                )}{" "}
                <span className="text-warning/70">
                  ({s.kind}, {s.score}% match)
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {step === 1 && draft && isQueued(draft.status) ? (
        <QueuedPanel
          draft={draft}
          onOutlineReady={(d) => {
            setDraft(d);
            setQaReport(null);
            setStep(2);
          }}
        />
      ) : step === 1 ? (
        <SetupForm
          defaultBusinessContext={defaultBusinessContext}
          onCreated={(d, similar) => {
            setDraft(d);
            setQaReport(null);
            setSimilarPosts(similar);
            setStep(2);
          }}
        />
      ) : null}

      {step === 2 && draft ? (
        <OutlineReview
          draft={draft}
          onDraftUpdated={(d) => setDraft(d)}
          onDraftGenerated={(res) => applyDraftResponse(res, 3)}
        />
      ) : null}

      {step === 3 && draft ? (
        <DraftReview
          draft={draft}
          qaReport={qaReport}
          onDraftUpdated={(d) => {
            setDraft(d);
            setQaReport((d.qaReport as QaReport | null) ?? qaReport);
          }}
          onQaReport={(res) => applyDraftResponse(res, 3)}
        />
      ) : null}
    </div>
  );
}
