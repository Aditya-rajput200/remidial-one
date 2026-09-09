"use client";

import { Check, X, AlertTriangle, ShieldAlert, Sparkle } from "lucide-react";
import { cn } from "@/lib/cn";
import type { QaReport } from "./api";

function StatChip({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "warn" | "bad" | "good" }) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-xl border px-3 py-2",
        tone === "good" && "border-lime/40 bg-lime-soft/40",
        tone === "warn" && "border-warning/30 bg-warning-soft",
        tone === "bad" && "border-error/30 bg-error-soft",
        tone === "default" && "border-border bg-surface",
      )}
    >
      <span className="text-[11px] uppercase tracking-wide text-muted-2">{label}</span>
      <span className="text-sm font-semibold text-ink">{value}</span>
    </div>
  );
}

export function QaReportPanel({
  report,
  targetWordCount,
  onFlagClick,
}: {
  report: QaReport;
  targetWordCount: number;
  onFlagClick: (text: string) => void;
}) {
  const ready = report.verdict === "READY_TO_PUBLISH";
  const wcDelta = targetWordCount ? Math.round(((report.actualWordCount - targetWordCount) / targetWordCount) * 100) : 0;
  const wcWithin10 = Math.abs(wcDelta) <= 10;
  const densityPct = report.keywordDensity <= 1 ? report.keywordDensity * 100 : report.keywordDensity;
  // Density de-weighted per review: only >3% is a real problem; low is fine.
  const densityTone = densityPct > 3 ? "bad" : "good";
  const compliance = report.complianceRiskClaims ?? [];
  const mismatch = report.titleContentMismatch && report.titleContentMismatch.toLowerCase() !== "none"
    ? report.titleContentMismatch
    : null;

  return (
    <div className="flex flex-col gap-5">
      {/* Verdict */}
      <div
        className={cn(
          "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold",
          ready ? "bg-lime-soft text-ink" : "bg-warning-soft text-warning",
        )}
      >
        {ready ? <Check className="h-5 w-5" aria-hidden /> : <AlertTriangle className="h-5 w-5" aria-hidden />}
        {ready ? "READY TO PUBLISH" : "NEEDS REVISION"}
      </div>

      {/* Stat chips */}
      <div className="grid grid-cols-2 gap-2">
        <StatChip
          label="Word count"
          value={`${report.actualWordCount} / ${targetWordCount}${wcDelta ? ` (${wcDelta > 0 ? "+" : ""}${wcDelta}%)` : ""}`}
          tone={wcWithin10 ? "good" : "warn"}
        />
        <StatChip
          label="Keyword density"
          value={`${densityPct.toFixed(2)}%`}
          tone={densityTone}
        />
        <StatChip label="Flesch reading ease" value={String(report.fleschScore || "—")} />
        <StatChip
          label="Flags"
          value={`${report.unverifiedClaims.length + compliance.length} risk · ${report.genericPhrasing.length} generic`}
          tone={report.unverifiedClaims.length || compliance.length ? "bad" : report.genericPhrasing.length ? "warn" : "good"}
        />
      </div>

      {mismatch ? (
        <div className="flex items-start gap-2 rounded-xl border border-error/30 bg-error-soft px-3 py-2 text-sm text-error">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            <span className="font-semibold">Title / content mismatch:</span> {mismatch}
          </span>
        </div>
      ) : null}

      {/* Checklist */}
      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink">Checklist</h3>
        <ul className="flex flex-col gap-2">
          {report.checklist.map((item, i) => {
            const Icon = item.status === "pass" ? Check : item.status === "warn" ? AlertTriangle : X;
            const color =
              item.status === "pass" ? "text-lime-deep" : item.status === "warn" ? "text-warning" : "text-error";
            return (
              <li key={i} className="flex gap-2 text-sm">
                <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", color)} aria-hidden />
                <span>
                  <span className="font-medium text-ink">{item.check}</span>
                  {item.detail ? <span className="text-muted"> — {item.detail}</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Unverified claims */}
      <FlagList
        title="Unverified claims"
        icon={<ShieldAlert className="h-4 w-4 text-error" aria-hidden />}
        empty="No unverified factual claims found."
        items={report.unverifiedClaims}
        onItemClick={onFlagClick}
        itemClassName="border-error/30 bg-error-soft"
      />

      {/* Compliance / outcome-claim risk */}
      <FlagList
        title="Compliance / outcome-claim risk"
        icon={<ShieldAlert className="h-4 w-4 text-error" aria-hidden />}
        empty="No guaranteed-outcome or superiority claims found."
        items={compliance}
        onItemClick={onFlagClick}
        itemClassName="border-error/30 bg-error-soft"
      />

      {/* Generic phrasing */}
      <FlagList
        title="Generic phrasing"
        icon={<AlertTriangle className="h-4 w-4 text-warning" aria-hidden />}
        empty="Nothing flagged as boilerplate."
        items={report.genericPhrasing}
        onItemClick={onFlagClick}
        itemClassName="border-warning/30 bg-warning-soft"
      />

      {/* Suggested additions */}
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Sparkle className="h-4 w-4 text-lime-deep" aria-hidden /> Suggested additions
        </h3>
        {report.suggestedAdditions.length ? (
          <ul className="flex flex-col gap-1.5 text-sm text-muted">
            {report.suggestedAdditions.map((s, i) => (
              <li key={i} className="rounded-lg border border-border bg-surface px-3 py-2">
                {s}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-2">None.</p>
        )}
      </section>
    </div>
  );
}

function FlagList({
  title,
  icon,
  empty,
  items,
  onItemClick,
  itemClassName,
}: {
  title: string;
  icon: React.ReactNode;
  empty: string;
  items: string[];
  onItemClick: (text: string) => void;
  itemClassName: string;
}) {
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
        {icon} {title} <span className="text-muted-2">({items.length})</span>
      </h3>
      {items.length ? (
        <ul className="flex flex-col gap-1.5">
          {items.map((text, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => onItemClick(text)}
                className={cn(
                  "w-full rounded-lg border px-3 py-2 text-left text-sm text-ink transition-colors hover:brightness-95",
                  itemClassName,
                )}
              >
                “{text}”
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-2">{empty}</p>
      )}
    </section>
  );
}
