"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronUp, Info, Minus, X, AlertTriangle, CircleAlert, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatINR, formatINRCompact, formatPct, paiseToInput, parseRupeesToPaise } from "@/lib/finance/money";
import type { Comparison } from "@/lib/finance/growth";

/* ------------------------------------------------------------------ format */

export type Unit = "money" | "count" | "pct" | "hours" | "x";

export function fmtValue(value: number | null | undefined, unit: Unit, opts: { compact?: boolean; exact?: boolean } = {}): string {
  if (value === null || value === undefined) return "—";
  if (unit === "money") return opts.compact ? formatINRCompact(value) : formatINR(value, { exact: opts.exact });
  if (unit === "pct") return formatPct(value, 1);
  if (unit === "hours") return `${value.toLocaleString("en-IN", { maximumFractionDigits: 1 })} h`;
  if (unit === "x") return `${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}×`;
  return value.toLocaleString("en-IN");
}

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00+05:30` : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—";

/* ------------------------------------------------------------- count-up */

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Eased count from the previous value to the new one (700ms). Snaps when motion is reduced. */
export function useCountUp(target: number | null | undefined, duration = 700): number | null {
  const [shown, setShown] = useState<number>(0);
  const from = useRef<number>(0);
  useEffect(() => {
    if (target === null || target === undefined) return;
    const reduce = prefersReducedMotion();
    const start = performance.now();
    const origin = from.current;
    let raf = requestAnimationFrame(function tick(now: number) {
      const t = reduce ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(t === 1 ? target : Math.round((origin + (target - origin) * eased) * 100) / 100);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    });
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return target === null || target === undefined ? null : shown;
}

/* --------------------------------------------------------------- pieces */

export function Delta({ c, unit, compact = false }: { c: Comparison | null; unit: Unit; compact?: boolean }) {
  if (!c) return null;
  const tone = c.tone === "good" ? "bg-success-soft text-success" : c.tone === "bad" ? "bg-error-soft text-error" : "bg-surface-alt text-muted";
  const Icon = c.direction === "up" ? ArrowUpRight : c.direction === "down" ? ArrowDownRight : Minus;
  const pct = c.label ?? (c.pct === null ? "N/A" : c.diff === 0 ? "No change" : `${c.pct > 0 ? "+" : ""}${c.pct.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`);
  const diff = unit === "pct" ? `${c.diff > 0 ? "+" : ""}${c.diff.toFixed(1)} pts` : `${c.diff > 0 ? "+" : c.diff < 0 ? "−" : ""}${fmtValue(Math.abs(c.diff), unit, { compact: true })}`;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-xs">
      <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium tabular-nums", tone)}>
        <Icon className="h-3 w-3" aria-hidden />
        {pct}
      </span>
      {!compact ? <span className="tabular-nums text-muted-2">{diff}</span> : null}
    </span>
  );
}

export function InfoTip({ children, label = "How this is calculated" }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label={label} aria-describedby={open ? id : undefined} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onClick={() => setOpen((v) => !v)} className="rounded-full text-muted-2 transition-colors hover:text-ink">
        <Info className="h-3.5 w-3.5" aria-hidden />
      </button>
      {open ? (
        <span id={id} role="tooltip" className="fin-fade absolute bottom-full left-1/2 z-30 mb-2 w-64 -translate-x-1/2 rounded-xl border border-border bg-ink px-3 py-2 text-xs leading-relaxed text-white shadow-lift">
          {children}
        </span>
      ) : null}
    </span>
  );
}

export type KpiLike = {
  key: string;
  label: string;
  unit: Unit;
  value: number | null;
  comparison: Comparison | null;
  formula: string;
  source: string;
  href?: string;
  basis?: "flow" | "balance" | "current";
};

export function KpiCard({ kpi, index = 0, emphasis = false }: { kpi: KpiLike; index?: number; emphasis?: boolean }) {
  const shown = useCountUp(kpi.value);
  const body = (
    <div
      className={cn(
        "fin-rise fin-card group flex h-full flex-col justify-between gap-3 rounded-2xl border bg-white p-4",
        emphasis ? "border-lime/40 bg-gradient-to-br from-lime-soft/60 to-white" : "border-border",
      )}
      style={{ "--i": index } as CSSProperties}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium leading-snug text-muted">{kpi.label}</p>
        <InfoTip>
          <span className="block">{kpi.formula}</span>
          <span className="mt-1 block text-white/60">Source: {kpi.source}</span>
          {kpi.basis === "balance" ? <span className="mt-1 block text-white/60">Balance as of the range end.</span> : null}
          {kpi.basis === "current" ? <span className="mt-1 block text-white/60">Right now (not filtered by date).</span> : null}
        </InfoTip>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className={cn("text-2xl font-semibold tracking-tight tabular-nums", kpi.value !== null && kpi.value < 0 ? "text-error" : "text-ink")}>
          {fmtValue(shown, kpi.unit, { compact: kpi.unit === "money" && Math.abs(kpi.value ?? 0) >= 1_00_00_000 })}
        </p>
        {kpi.comparison ? (
          <Delta c={kpi.comparison} unit={kpi.unit} />
        ) : (
          <span className="text-xs text-muted-2">{kpi.basis === "current" ? "Live" : "No comparison"}</span>
        )}
      </div>
    </div>
  );
  return kpi.href ? (
    <Link href={kpi.href} className="block h-full rounded-2xl focus-visible:outline-offset-4" aria-label={`${kpi.label}: open details`}>
      {body}
    </Link>
  ) : (
    body
  );
}

export function Panel({
  title,
  description,
  action,
  children,
  className,
  index = 0,
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  index?: number;
}) {
  return (
    <section className={cn("fin-rise rounded-2xl border border-border bg-white p-5 sm:p-6", className)} style={{ "--i": index } as CSSProperties}>
      {title || action ? (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h2 className="text-base font-semibold tracking-tight text-ink">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-baseline justify-between gap-3 first:mt-0">
      <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-muted-2">{children}</h2>
      {hint ? <span className="text-xs text-muted-2">{hint}</span> : null}
    </div>
  );
}

export function Shimmer({ className }: { className?: string }) {
  return <div className={cn("fin-shimmer rounded-xl", className)} aria-hidden />;
}

export function KpiGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <Shimmer key={i} className="h-[118px] rounded-2xl" />
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <KpiGridSkeleton />
      <Shimmer className="h-72 rounded-2xl" />
      <Shimmer className="h-56 rounded-2xl" />
    </div>
  );
}

/** Error card. A 503 from the finance API means the migration isn't applied yet. */
export function ErrorCard({ error, onRetry }: { error: string; onRetry?: () => void }) {
  const setup = /migration|not set up|setup/i.test(error);
  return (
    <div className={cn("fin-rise flex items-start gap-3 rounded-2xl border p-5", setup ? "border-warning/30 bg-warning-soft" : "border-error/20 bg-error-soft")}>
      <AlertTriangle className={cn("mt-0.5 h-5 w-5 shrink-0", setup ? "text-warning" : "text-error")} aria-hidden />
      <div className="min-w-0 text-sm">
        <p className="font-semibold text-ink">{setup ? "Finance tables aren't set up yet" : "Couldn't load this view"}</p>
        <p className="mt-1 text-muted">{error}</p>
        {onRetry ? (
          <button type="button" onClick={onRetry} className="mt-3 rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-white hover:bg-ink-soft">
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="fin-fade flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong px-6 py-10 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      {children ? <p className="max-w-md text-sm text-muted">{children}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

const BADGE_TONE: Record<string, string> = {
  good: "bg-success-soft text-success",
  bad: "bg-error-soft text-error",
  warn: "bg-warning-soft text-warning",
  info: "bg-[#e8f1fb] text-[#1d5fae]",
  neutral: "bg-surface-alt text-muted",
};

const STATUS_TONE: Record<string, keyof typeof BADGE_TONE> = {
  PAID: "good",
  POSTED: "neutral",
  ACTIVE: "good",
  COMPLETED: "good",
  SUCCEEDED: "good",
  CLOSED: "info",
  OPEN: "neutral",
  APPROVED: "info",
  PROCESSING: "info",
  PENDING: "warn",
  DUE: "warn",
  UNPAID: "warn",
  PARTIALLY_PAID: "warn",
  PARTIALLY_REFUNDED: "warn",
  ON_HOLD: "warn",
  ON_LEAVE: "warn",
  DRAFT: "neutral",
  PAUSED: "neutral",
  FAILED: "bad",
  VOID: "bad",
  REFUNDED: "bad",
  CANCELLED: "neutral",
  EXPIRED: "neutral",
  EXITED: "neutral",
  CREATED: "neutral",
};

export function Badge({ children, tone }: { children: ReactNode; tone?: keyof typeof BADGE_TONE }) {
  const key = typeof children === "string" ? children : "";
  const t = tone ?? STATUS_TONE[key] ?? "neutral";
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide", BADGE_TONE[t])}>{typeof children === "string" ? children.replaceAll("_", " ") : children}</span>;
}

/** Ranked bars, single hue, grow-in animation. */
export function BarList({ rows, unit = "count", empty = "No data in this range.", color = "#2fb201" }: { rows: { label: string; value: number; hint?: string }[]; unit?: Unit; empty?: string; color?: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((row, i) => (
        <li key={row.label} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">{row.label}</span>
            <span className="shrink-0 tabular-nums text-ink">
              {fmtValue(row.value, unit)}
              {row.hint ? <span className="ml-1.5 text-xs text-muted-2">{row.hint}</span> : null}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
            <div className="fin-bar h-1.5 rounded-full" style={{ width: `${Math.max(2, (Math.abs(row.value) / max) * 100)}%`, backgroundColor: color, "--i": i } as CSSProperties} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A labelled meter (progress toward a target/budget). */
export function Meter({ value, max, tone = "lime", label }: { value: number; max: number; tone?: "lime" | "warn" | "bad"; label?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const color = tone === "bad" ? "var(--color-error)" : tone === "warn" ? "#d08b00" : "var(--color-lime)";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-alt" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <div className="fin-bar h-2 rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}

export function AlertList({ alerts }: { alerts: { key: string; severity: "info" | "warning" | "critical"; title: string; detail: string; href?: string }[] }) {
  if (!alerts.length)
    return (
      <div className="fin-fade flex items-center gap-2 rounded-xl bg-success-soft px-4 py-3 text-sm text-success">
        <CheckCircle2 className="h-4 w-4" aria-hidden /> No alerts for this period.
      </div>
    );
  return (
    <ul className="flex flex-col gap-2">
      {alerts.map((a, i) => {
        const Icon = a.severity === "critical" ? CircleAlert : a.severity === "warning" ? AlertTriangle : Info;
        const tone = a.severity === "critical" ? "border-error/25 bg-error-soft/70" : a.severity === "warning" ? "border-warning/25 bg-warning-soft/70" : "border-border bg-surface";
        const iconTone = a.severity === "critical" ? "text-error" : a.severity === "warning" ? "text-warning" : "text-muted";
        const inner = (
          <div className={cn("fin-rise flex items-start gap-3 rounded-xl border px-4 py-3 transition-colors", tone, a.href && "hover:border-ink/20")} style={{ "--i": i } as CSSProperties}>
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", iconTone)} aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">
                <span className="sr-only">{a.severity}: </span>
                {a.title}
              </p>
              <p className="mt-0.5 text-sm text-muted">{a.detail}</p>
            </div>
          </div>
        );
        return <li key={a.key}>{a.href ? <Link href={a.href}>{inner}</Link> : inner}</li>;
      })}
    </ul>
  );
}

/* ---------------------------------------------------------------- table */

export type Column<R> = {
  key: string;
  label: string;
  unit?: Unit;
  align?: "left" | "right";
  render?: (row: R) => ReactNode;
  sortValue?: (row: R) => number | string | null;
  className?: string;
};

export function DataTable<R extends Record<string, unknown>>({
  columns,
  rows,
  rowKey,
  onRowClick,
  empty = "Nothing to show for this range.",
  initialSort,
  footer,
  dense = false,
}: {
  columns: Column<R>[];
  rows: R[];
  rowKey: (row: R, i: number) => string;
  onRowClick?: (row: R) => void;
  empty?: ReactNode;
  initialSort?: { key: string; dir: "asc" | "desc" };
  footer?: ReactNode[];
  dense?: boolean;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    const val = (r: R) => (col.sortValue ? col.sortValue(r) : (r[col.key] as number | string | null));
    return [...rows].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      if (x === y) return 0;
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      const cmp = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sort.dir === "asc" ? cmp : -cmp;
    });
  }, [rows, sort, columns]);
  if (!rows.length) return typeof empty === "string" ? <p className="py-6 text-center text-sm text-muted">{empty}</p> : <>{empty}</>;
  const py = dense ? "py-2" : "py-2.5";
  return (
    <div className="-mx-5 overflow-x-auto sm:-mx-6">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted-2">
            {columns.map((c, i) => {
              const right = c.align === "right" || (c.align === undefined && c.unit !== undefined);
              const active = sort?.key === c.key;
              return (
                <th key={c.key} scope="col" className={cn("whitespace-nowrap font-medium", right ? "text-right" : "text-left", i === 0 ? "pl-5 pr-3 sm:pl-6" : "px-3", i === columns.length - 1 && "pr-5 sm:pr-6", py)} aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}>
                  <button type="button" className={cn("inline-flex items-center gap-1 transition-colors hover:text-ink", active && "text-ink")} onClick={() => setSort(active && sort!.dir === "desc" ? { key: c.key, dir: "asc" } : { key: c.key, dir: "desc" })}>
                    {c.label}
                    {active ? sort!.dir === "asc" ? <ChevronUp className="h-3 w-3" aria-hidden /> : <ChevronDown className="h-3 w-3" aria-hidden /> : null}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row, r) => (
            <tr
              key={rowKey(row, r)}
              className={cn("border-b border-border transition-colors last:border-0", onRowClick && "cursor-pointer hover:bg-surface")}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={onRowClick ? (e) => (e.key === "Enter" ? onRowClick(row) : undefined) : undefined}
            >
              {columns.map((c, i) => {
                const right = c.align === "right" || (c.align === undefined && c.unit !== undefined);
                const raw = row[c.key];
                return (
                  <td key={c.key} className={cn("whitespace-nowrap text-ink", right ? "text-right tabular-nums" : "text-left", i === 0 ? "pl-5 pr-3 sm:pl-6" : "px-3", i === columns.length - 1 && "pr-5 sm:pr-6", py, c.className)}>
                    {c.render ? c.render(row) : c.unit ? fmtValue(raw as number | null, c.unit) : ((raw as ReactNode) ?? "—")}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {footer ? (
          <tfoot>
            <tr className="border-t-2 border-border-strong bg-surface/60 font-semibold">
              {footer.map((cell, i) => (
                <td key={i} className={cn("whitespace-nowrap tabular-nums text-ink", i === 0 ? "pl-5 pr-3 text-left sm:pl-6" : "px-3 text-right", i === footer.length - 1 && "pr-5 sm:pr-6", py)}>
                  {cell}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

/* --------------------------------------------------------------- drawer */

export function Drawer({ open, onClose, title, description, children, footer, wide = false }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = panel.current?.querySelector<HTMLElement>("input, select, textarea, button[data-autofocus]");
    first?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="fin-fade absolute inset-0 bg-ink/30 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={panel} className={cn("fin-drawer relative flex h-full w-full flex-col bg-white shadow-lift", wide ? "max-w-2xl" : "max-w-lg")}>
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
            {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink" aria-label="Close panel">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface/50 px-5 py-3 sm:px-6">{footer}</footer> : null}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- forms */

const inputCls =
  "h-10 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink outline-none transition-[border-color,box-shadow] placeholder:text-muted-2 focus:border-lime focus:ring-4 focus:ring-lime/15 disabled:bg-surface disabled:text-muted";

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
      {error ? <span className="text-xs text-error">{error}</span> : hint ? <span className="text-xs text-muted-2">{hint}</span> : null}
    </label>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputCls, props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(inputCls, "h-auto min-h-[84px] py-2", props.className)} />;
}

export function SelectInput({ options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  return (
    <select {...props} className={cn(inputCls, "pr-8", props.className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Rupee input that stores paise. Shows ₹ prefix; never uses floats for the stored value. */
export function MoneyInput({ value, onChange, allowNegative = false, ...rest }: { value: number | null; onChange: (paise: number | null) => void; allowNegative?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [text, setText] = useState(paiseToInput(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      setText(paiseToInput(value));
      last.current = value;
    }
  }, [value]);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-2">₹</span>
      <input
        {...rest}
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          const t = e.target.value;
          if (!/^-?[\d,]*\.?\d{0,2}$/.test(t) || (!allowNegative && t.startsWith("-"))) return;
          setText(t);
          const p = t === "" || t === "-" ? null : parseRupeesToPaise(t);
          last.current = p;
          onChange(p);
        }}
        className={cn(inputCls, "pl-7 tabular-nums")}
      />
    </div>
  );
}

export function PrimaryButton({ children, busy, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || busy}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-sm font-medium text-white transition-[background-color,transform] hover:bg-ink-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    >
      {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function GhostButton({ children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 text-sm font-medium text-ink transition-[border-color,background-color,transform] hover:border-ink/40 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Segmented control with a sliding active pill. */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const measure = useCallback(() => {
    const el = refs.current[value];
    if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value]);
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  return (
    <div role="radiogroup" aria-label={label} className="relative inline-flex rounded-full bg-surface-alt p-1 text-xs font-medium">
      {pill ? <span className="absolute top-1 bottom-1 rounded-full bg-white shadow-card transition-[left,width] duration-300 ease-out" style={{ left: pill.left, width: pill.width }} aria-hidden /> : null}
      {options.map((o) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[o.value] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn("relative z-10 rounded-full px-3 py-1.5 transition-colors", o.value === value ? "text-ink" : "text-muted hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded-full" style={{ backgroundColor: i.dashed ? "transparent" : i.color, borderTop: i.dashed ? `2px dashed ${i.color}` : undefined }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-2">{label}</p>
      <p className={cn("mt-0.5 text-lg font-semibold tabular-nums tracking-tight", tone === "bad" ? "text-error" : tone === "good" ? "text-success" : "text-ink")}>{value}</p>
      {sub ? <p className="text-xs text-muted-2">{sub}</p> : null}
    </div>
  );
}
