"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export const inputCls = "h-10 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink focus:border-ink/40 focus:outline-none";

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-border bg-white p-5", className)}>
      {title || actions ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title ? <h2 className="font-semibold text-ink">{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1 text-sm", className)}>
      <span className="font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted-2">{hint}</span> : null}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[#2fb201]" />
      {label}
    </label>
  );
}

/** "5" or "2.5" percent ⇄ bps, kept as text while editing. */
export const pctToBps = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
export const bpsToPct = (b: number | null | undefined) => (b == null ? "" : String(b / 100));

export function Th({ children, right }: { children: ReactNode; right?: boolean }) {
  return <th className={cn("whitespace-nowrap py-2 pr-3 text-xs font-medium text-muted-2", right ? "text-right" : "text-left")}>{children}</th>;
}
export function Td({ children, right, className }: { children: ReactNode; right?: boolean; className?: string }) {
  return <td className={cn("py-2 pr-3 align-top", right && "text-right", className)}>{children}</td>;
}
