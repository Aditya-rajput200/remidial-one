"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  FUNNEL_PATH,
  LEAD_STAGE_LABEL,
  PRIORITY_LABEL,
  stageIndex,
  type LeadStageKey,
} from "@/lib/leads/stages";

/** Client-safe money formatter (the server one lives in lib/payments/razorpay.ts). */
export function formatMoney(amountMinor: number, currency = "INR"): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(amountMinor / 100);
}

export function formatDate(value: string | Date | null | undefined, withTime = false): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}

const STAGE_TONE: Partial<Record<LeadStageKey, string>> = {
  NEW_INQUIRY: "bg-sky-50 text-sky-800 border-sky-200",
  ASSIGNED: "bg-sky-50 text-sky-800 border-sky-200",
  DEMO_BOOKED: "bg-amber-50 text-amber-800 border-amber-200",
  DEMO_COMPLETED: "bg-amber-50 text-amber-800 border-amber-200",
  PACKAGE_SELECTED: "bg-violet-50 text-violet-800 border-violet-200",
  PAYMENT_PENDING: "bg-violet-50 text-violet-800 border-violet-200",
  CONVERTED: "bg-lime-soft text-ink border-lime/40",
  LOST: "bg-surface text-muted border-border",
};

export function StageBadge({ stage }: { stage: string }) {
  const key = stage as LeadStageKey;
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        STAGE_TONE[key] ?? "bg-white text-ink border-border-strong",
      )}
    >
      {LEAD_STAGE_LABEL[key] ?? stage}
    </span>
  );
}

const PRIORITY_TONE: Record<string, string> = {
  LOW: "text-muted",
  MEDIUM: "text-ink",
  HIGH: "text-amber-700",
  URGENT: "text-error font-semibold",
};

export function PriorityLabel({ priority }: { priority: string }) {
  return (
    <span className={cn("text-xs", PRIORITY_TONE[priority])}>
      {PRIORITY_LABEL[priority as keyof typeof PRIORITY_LABEL] ?? priority}
    </span>
  );
}

const DEMO_LABEL: Record<string, string> = {
  SCHEDULED: "Booked",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  RESCHEDULED: "Rescheduled",
  NO_SHOW: "No-show",
};

export function DemoStatusLabel({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="text-xs text-muted-2">Not booked</span>;
  return (
    <span
      className={cn(
        "text-xs font-medium",
        status === "COMPLETED" ? "text-lime-deep" : status === "SCHEDULED" ? "text-amber-700" : "text-muted",
      )}
    >
      {DEMO_LABEL[status] ?? status}
    </span>
  );
}

/**
 * The funnel as a step indicator. Completed steps are filled, the current
 * one is ringed; a LOST lead shows where it stopped plus a "Lost" marker.
 */
export function LeadProgress({ stage, lostFrom }: { stage: string; lostFrom?: string | null }) {
  const key = stage as LeadStageKey;
  const lost = key === "LOST";
  const reached = lost ? (lostFrom ? stageIndex(lostFrom as LeadStageKey) : 0) : stageIndex(key);

  return (
    <div className="rounded-2xl border border-border bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-2">Lead progress</span>
        <StageBadge stage={stage} />
      </div>
      <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="Lead funnel">
        {FUNNEL_PATH.map((step, i) => {
          const done = i < reached || (!lost && i === reached && key === "CONVERTED");
          const current = !lost && i === reached && key !== "CONVERTED";
          return (
            <li key={step} className="flex min-w-[72px] flex-1 flex-col items-center gap-1.5 text-center">
              <span
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold",
                  done && "border-lime bg-lime text-white",
                  current && "border-ink bg-white text-ink ring-2 ring-lime/50",
                  !done && !current && "border-border bg-surface text-muted-2",
                )}
                aria-current={current ? "step" : undefined}
              >
                {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
              </span>
              <span className={cn("text-[10px] leading-tight", current ? "font-semibold text-ink" : "text-muted")}>
                {LEAD_STAGE_LABEL[step]}
              </span>
            </li>
          );
        })}
      </ol>
      {lost ? <p className="mt-2 text-xs text-error">This lead is marked lost. It can be reopened by changing the stage.</p> : null}
    </div>
  );
}

/** Pill-style segmented control used for view tabs. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { key: T; label: string; count?: number }[];
  onChange: (key: T) => void;
}) {
  return (
    <div className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-white p-1">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          onClick={() => onChange(option.key)}
          className={cn(
            "whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-150",
            value === option.key ? "bg-ink text-white" : "text-muted hover:text-ink",
          )}
        >
          {option.label}
          {option.count !== undefined ? (
            <span className={cn("ml-1.5 text-xs", value === option.key ? "text-white/70" : "text-muted-2")}>
              {option.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** A labelled section card for detail pages. */
export function DetailSection({
  title,
  action,
  children,
  id,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="rounded-2xl border border-border bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink sm:text-lg">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Definition list of label/value pairs, two columns on wider screens. */
export function Facts({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs text-muted-2">{item.label}</dt>
          <dd className="mt-0.5 break-words text-sm text-ink">{item.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Reads a stage label for a stage key — tolerant of unknown values. */
export function stageLabel(stage: string): string {
  return LEAD_STAGE_LABEL[stage as LeadStageKey] ?? stage;
}
