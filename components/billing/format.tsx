import { cn } from "@/lib/cn";

export const inr = (minor: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: minor % 100 === 0 ? 0 : 2 }).format(minor / 100);

export const shortDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—";

export const dateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—";

export const CYCLE_TEXT: Record<string, string> = {
  SINGLE_CLASS: "Single class",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  PREPAID: "Class package",
};

type Tone = "ok" | "warn" | "bad" | "info" | "muted";
const TONES: Record<Tone, string> = {
  ok: "bg-success-soft text-success",
  warn: "bg-warning-soft text-warning",
  bad: "bg-error-soft text-error",
  info: "bg-lime-soft text-ink",
  muted: "bg-surface text-muted",
};

/** Plain-language labels for parents: Paid / Pending / Failed / Refunded / Active / Expired / Overdue. */
const STATUS: Record<string, [string, Tone]> = {
  PAID: ["Paid", "ok"],
  CREATED: ["Pending", "warn"],
  PENDING: ["Pending", "warn"],
  AUTHORIZED: ["Processing", "warn"],
  FAILED: ["Failed", "bad"],
  EXPIRED: ["Expired", "muted"],
  CANCELLED: ["Cancelled", "muted"],
  REFUNDED: ["Refunded", "info"],
  PARTIALLY_REFUNDED: ["Part refunded", "info"],
  ACTIVE: ["Active", "ok"],
  EXHAUSTED: ["Used up", "warn"],
  AWAITING_PAYMENT: ["Payment due", "warn"],
  DRAFT: ["Draft", "muted"],
  OVERDUE: ["Overdue", "bad"],
  SENT: ["Sent", "ok"],
  SKIPPED: ["Skipped", "muted"],
  OPEN: ["Open", "warn"],
  RESOLVED: ["Resolved", "ok"],
  IGNORED: ["Ignored", "muted"],
  CRITICAL: ["Critical", "bad"],
  WARNING: ["Warning", "warn"],
  INFO: ["Info", "muted"],
  SUCCEEDED: ["Done", "ok"],
  RUNNING: ["Running", "info"],
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const [label, tone] = STATUS[status] ?? [status.replace(/_/g, " ").toLowerCase(), "muted" as Tone];
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", TONES[tone], className)}>{label}</span>;
}

export function Tile({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "lime" }) {
  return (
    <div className={cn("rounded-2xl border border-border bg-white p-4", tone === "lime" && "border-lime/30 bg-lime-soft/40")}>
      <div className="text-xs font-medium text-muted-2">{label}</div>
      <div className="mt-1 text-xl font-semibold text-ink">{value}</div>
      {hint ? <div className="mt-0.5 text-xs text-muted">{hint}</div> : null}
    </div>
  );
}

export function CreditBar({ total, used, className }: { total: number; used: number; className?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  return (
    <div className={className}>
      <div className="h-3 w-full overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Classes used">
        <div className="h-full rounded-full bg-brand-gradient transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted">
        <span>{used} used</span>
        <span>{pct}% complete</span>
      </div>
    </div>
  );
}
