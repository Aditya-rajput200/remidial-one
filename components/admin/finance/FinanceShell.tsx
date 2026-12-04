"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, Scale } from "lucide-react";
import { cn } from "@/lib/cn";
import { useUrlState } from "@/lib/client/useUrlState";
import { usePermissions } from "@/lib/client/usePermissions";
import { RANGE_PRESETS, resolveRange } from "@/lib/finance/periods";
import { fmtDate, InfoTip } from "@/components/admin/finance/ui";

export const FINANCE_TABS: { href: string; label: string; permission: string; ranged: boolean }[] = [
  { href: "/admin/finance", label: "Overview", permission: "finance.read", ranged: true },
  { href: "/admin/finance/students", label: "Students", permission: "finance.read", ranged: true },
  { href: "/admin/finance/revenue", label: "Revenue", permission: "finance.read", ranged: true },
  { href: "/admin/finance/teachers", label: "Teachers", permission: "finance.read", ranged: true },
  { href: "/admin/finance/team", label: "Team & Payroll", permission: "payroll.read", ranged: false },
  { href: "/admin/finance/marketing", label: "Marketing", permission: "marketing.read", ranged: true },
  { href: "/admin/finance/expenses", label: "Expenses", permission: "finance.read", ranged: true },
  { href: "/admin/finance/profitability", label: "Profitability", permission: "finance.read", ranged: true },
  { href: "/admin/finance/budgets", label: "Budget & Forecast", permission: "finance.read", ranged: false },
  { href: "/admin/finance/reports", label: "Reports", permission: "finance.read", ranged: true },
  { href: "/admin/finance/closing", label: "Month-end", permission: "finance.read", ranged: false },
  { href: "/admin/finance/settings", label: "Settings", permission: "finance.read", ranged: false },
];

/** "range=…&from=…&to=…" from the URL, for API calls. Defaults to this month. */
export function useRangeQuery(): { qs: string; label: string; fromKey: string; toKey: string } {
  const sp = useSearchParams();
  const preset = sp.get("range") ?? "this_month";
  const from = sp.get("from");
  const to = sp.get("to");
  return useMemo(() => {
    const p = new URLSearchParams({ range: preset });
    if (preset === "custom") {
      if (from) p.set("from", from);
      if (to) p.set("to", to);
    }
    let label: string = RANGE_PRESETS.find((r) => r.key === preset)?.label ?? "This month";
    let fromKey = "";
    let toKey = "";
    try {
      const r = resolveRange(preset, { from, to });
      label = r.label;
      fromKey = r.fromKey;
      toKey = r.toKey;
    } catch {
      /* invalid custom range — the API answers with the error */
    }
    return { qs: p.toString(), label, fromKey, toKey };
  }, [preset, from, to]);
}

function RangePicker() {
  const { get, set } = useUrlState();
  const preset = get("range", "this_month");
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(get("from"));
  const [to, setTo] = useState(get("to"));
  const box = useRef<HTMLDivElement>(null);
  const current = useRangeQuery();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const customError = (() => {
    if (!from || !to) return null;
    try {
      resolveRange("custom", { from, to });
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Invalid range";
    }
  })();

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-white pl-3 pr-2.5 text-sm font-medium text-ink shadow-sm transition-colors hover:border-ink/40"
      >
        <CalendarDays className="h-4 w-4 text-lime-deep" aria-hidden />
        <span className="whitespace-nowrap">{current.label}</span>
        {current.fromKey ? (
          <span className="hidden whitespace-nowrap text-xs font-normal text-muted-2 md:inline">
            {fmtDate(current.fromKey)} – {fmtDate(current.toKey)}
          </span>
        ) : null}
        <ChevronDown className={cn("h-4 w-4 text-muted transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>
      {open ? (
        <div role="dialog" aria-label="Choose a date range" className="fin-rise absolute right-0 z-40 mt-2 w-[300px] rounded-2xl border border-border bg-white p-2 shadow-lift">
          <ul className="grid grid-cols-2 gap-1">
            {RANGE_PRESETS.filter((p) => p.key !== "custom").map((p) => (
              <li key={p.key}>
                <button
                  type="button"
                  onClick={() => {
                    set({ range: p.key === "this_month" ? null : p.key, from: null, to: null });
                    setOpen(false);
                  }}
                  className={cn("flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[13px] transition-colors", preset === p.key ? "bg-lime-soft font-medium text-ink" : "text-muted hover:bg-surface hover:text-ink")}
                >
                  {p.label}
                  {preset === p.key ? <Check className="h-3.5 w-3.5 text-lime-deep" aria-hidden /> : null}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 border-t border-border px-1.5 pb-1 pt-3">
            <p className="mb-2 text-xs font-medium text-muted">Custom range (inclusive)</p>
            <div className="flex items-center gap-2">
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" className="h-9 w-full rounded-lg border border-border px-2 text-xs" />
              <span className="text-muted-2">–</span>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" className="h-9 w-full rounded-lg border border-border px-2 text-xs" />
            </div>
            {customError ? <p className="mt-1.5 text-xs text-error">{customError}</p> : null}
            <button
              type="button"
              disabled={!from || !to || Boolean(customError)}
              onClick={() => {
                set({ range: "custom", from, to });
                setOpen(false);
              }}
              className="mt-2 h-9 w-full rounded-full bg-ink text-xs font-medium text-white transition-colors hover:bg-ink-soft disabled:opacity-40"
            >
              Apply custom range
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TabNav({ tabs }: { tabs: typeof FINANCE_TABS }) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const refs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const scroller = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ left: number; width: number; animate: boolean } | null>(null);
  const active = useMemo(() => {
    const exact = tabs.find((t) => t.href === pathname);
    if (exact) return exact.href;
    return [...tabs].sort((a, b) => b.href.length - a.href.length).find((t) => t.href !== "/admin/finance" && pathname.startsWith(t.href))?.href ?? "/admin/finance";
  }, [pathname, tabs]);
  const measure = useCallback(() => {
    const el = refs.current[active];
    if (el) {
      // Slide only between tabs; the first placement (and the one after the
      // tab list fills in) snaps, so the bar never sweeps in from the left.
      setBar((prev) => ({ left: el.offsetLeft, width: el.offsetWidth, animate: prev !== null && prev.width > 0 }));
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [active]);
  useLayoutEffect(() => {
    measure();
  }, [measure, tabs.length]);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  // Keep the date range when switching tabs.
  const carry = new URLSearchParams();
  for (const k of ["range", "from", "to"]) {
    const v = sp.get(k);
    if (v) carry.set(k, v);
  }
  const suffix = carry.toString() ? `?${carry}` : "";
  return (
    <div ref={scroller} className="relative -mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <nav aria-label="Finance sections" className="relative flex min-w-max gap-1 border-b border-border">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.ranged ? `${t.href}${suffix}` : t.href}
            ref={(el) => {
              refs.current[t.href] = el;
            }}
            aria-current={active === t.href ? "page" : undefined}
            className={cn("relative whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors", active === t.href ? "text-ink" : "text-muted hover:text-ink")}
          >
            {t.label}
          </Link>
        ))}
        {bar ? <span className={cn("absolute -bottom-px h-0.5 rounded-full bg-lime", bar.animate && "transition-[left,width] duration-300 ease-out")} style={{ left: bar.left, width: bar.width }} aria-hidden /> : null}
      </nav>
    </div>
  );
}

export function FinanceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { can, loaded } = usePermissions();
  const tabs = loaded ? FINANCE_TABS.filter((t) => can(t.permission)) : FINANCE_TABS.slice(0, 1);
  const ranged = FINANCE_TABS.find((t) => t.href === pathname)?.ranged ?? (pathname.startsWith("/admin/finance/teachers/") || pathname.startsWith("/admin/finance/reports/"));
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="fin-fade flex flex-col gap-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lime-deep">RemedialOne</p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Business &amp; Finance</h1>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Scale className="h-3.5 w-3.5" aria-hidden />
            Cash collections and recognised revenue shown separately · amounts in INR · IST dates
            <InfoTip label="Accounting basis">
              Collections are cash received (captured payments − refunds). Recognised revenue is earned only when a class is delivered. Prepaid money for future classes is a liability, not profit. Expenses and salaries are accrued to the month they belong to.
            </InfoTip>
          </p>
        </div>
        {ranged ? <RangePicker /> : null}
      </div>
      <TabNav tabs={tabs} />
      <div key={pathname} className="fin-fade">
        {children}
      </div>
    </div>
  );
}
