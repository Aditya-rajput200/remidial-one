"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { Settings2 } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { cn } from "@/lib/cn";
import type { Report, ReportRow } from "@/lib/finance/reports";
import type { buildOverview } from "@/lib/finance/overview";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { AlertList, DataTable, ErrorCard, fmtValue, InfoTip, PageSkeleton, Panel, Stat } from "@/components/admin/finance/ui";
import { FIN_VIZ, SignedBars, TrendChart } from "@/components/admin/finance/charts";

type Overview = Awaited<ReturnType<typeof buildOverview>>;
type ReportResponse = { name: string; range: string; report: Report };

const n = (r: ReportRow | undefined, k: string) => (typeof r?.[k] === "number" ? (r[k] as number) : 0);

/** The P&L as a statement: each line indented under what it adjusts. */
function Statement({ t }: { t: ReportRow }) {
  const lines: { label: string; value: number; kind?: "sub" | "total" | "minus" | "grand" | "note"; tip?: string }[] = [
    { label: "Gross fees (list price)", value: n(t, "grossFees") },
    { label: "Discounts", value: -n(t, "discounts"), kind: "minus" },
    { label: "Refunds", value: -n(t, "refunds"), kind: "minus" },
    { label: "Net collections (cash, incl. tax)", value: n(t, "netCollections"), kind: "sub" },
    { label: "Tax collected", value: -n(t, "tax"), kind: "minus", tip: "Tax is passed to the government — not RemedialOne's income." },
    { label: "Eligible collections", value: n(t, "eligibleCollections"), kind: "total", tip: "The base the profit target is measured on." },
    { label: "Recognised teaching revenue", value: n(t, "recognised"), kind: "note", tip: "Revenue earned by delivering classes. Collections for classes not yet delivered stay a liability." },
    { label: "Teacher share", value: -n(t, "teacherShare"), kind: "minus" },
    { label: "Platform commission", value: n(t, "platformShare"), kind: "sub" },
    { label: "Demo fees (platform)", value: n(t, "otherPlatform") },
    { label: "Platform revenue", value: n(t, "platformRevenue"), kind: "total" },
    { label: "Salaries", value: -n(t, "salaries"), kind: "minus" },
    { label: "Marketing", value: -n(t, "marketing"), kind: "minus" },
    { label: "Payment gateway charges", value: -n(t, "gateway"), kind: "minus", tip: "A platform cost — never deducted from the teacher's 70%." },
    { label: "Hosting & software", value: -n(t, "hosting"), kind: "minus" },
    { label: "Other operating expenses", value: -n(t, "otherExpenses"), kind: "minus" },
    { label: "Operating profit", value: n(t, "operatingProfit"), kind: "grand" },
  ];
  return (
    <dl className="flex flex-col">
      {lines.map((l, i) => (
        <div
          key={l.label}
          className={cn(
            "fin-rise flex items-baseline justify-between gap-4 py-2 text-sm",
            l.kind === "total" && "border-t border-border font-semibold",
            l.kind === "grand" && "mt-1 rounded-xl bg-surface px-3 py-3 text-base font-semibold",
            l.kind === "note" && "mt-3 border-t border-dashed border-border-strong pt-3",
            (l.kind === "minus" || l.kind === undefined) && "pl-4 text-muted",
          )}
          style={{ "--i": i } as CSSProperties}
        >
          <dt className="inline-flex items-center gap-1.5">
            {l.label}
            {l.tip ? <InfoTip>{l.tip}</InfoTip> : null}
          </dt>
          <dd className={cn("tabular-nums", l.value < 0 && l.kind !== "minus" ? "text-error" : l.kind === "minus" ? "text-muted" : "text-ink")}>
            {l.kind === "minus" && l.value ? "− " : ""}
            {fmtValue(Math.abs(l.value), "money", { exact: l.kind === "grand" })}
            {l.kind !== "minus" && l.value < 0 ? " loss" : ""}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function FinanceProfitabilityPage() {
  const { qs } = useRangeQuery();
  const { can } = usePermissions();
  const { data: pnl, error } = useApi<ReportResponse>(`/api/admin/finance/reports/pnl-monthly?${qs}&format=json`, { keepPreviousData: true });
  const { data: o } = useApi<Overview>(`/api/admin/finance/overview?${qs}`, { keepPreviousData: true });
  if (error && !pnl) return <ErrorCard error={error} />;
  if (!pnl || !o) return <PageSkeleton />;
  const t = pnl.report.totals ?? {};
  const months = pnl.report.rows;
  const target = o.target;
  const rows = months.map((r) => ({ label: String(r.period), profit: n(r, "operatingProfit"), margin: (r.collectionMargin as number | null) ?? null, target: (r.targetPct as number | null) ?? null, platformRevenue: n(r, "platformRevenue"), expenses: n(r, "totalExpenses") }));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-5">
        <Panel title="Profit & loss" description={pnl.range} className="lg:col-span-3" index={0}>
          <Statement t={t} />
        </Panel>
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Panel
            title="Profit target"
            description="Measured on eligible collections, the founder's definition."
            action={can("finance.manage") ? <Link href="/admin/finance/settings" className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"><Settings2 className="h-3.5 w-3.5" aria-hidden /> Change</Link> : null}
            index={1}
          >
            <div className="grid grid-cols-2 gap-4">
              <Stat label="Target" value={fmtValue(target.targetPct, "pct")} sub={`= ${fmtValue(target.targetAmountMinor, "money")} profit`} />
              <Stat label="Actual margin" value={fmtValue(target.actualPct, "pct")} tone={target.achieved === false ? "bad" : target.achieved ? "good" : undefined} sub={target.achieved === null ? "No collections" : target.achieved ? "Target met" : "Below target"} />
              <Stat label="Gap to target" value={fmtValue(target.gapMinor, "money")} tone={target.gapMinor < 0 ? "bad" : "good"} sub={target.gapPts === null ? undefined : `${target.gapPts > 0 ? "+" : ""}${target.gapPts.toFixed(1)} pts`} />
              <Stat label="Platform revenue margin" value={fmtValue(t.platformMargin as number | null, "pct")} sub="Operating profit ÷ platform revenue" />
            </div>
          </Panel>
          <Panel title="What the alerts say" index={2}>
            <AlertList alerts={o.alerts} />
          </Panel>
        </div>
      </div>
      {rows.length > 1 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Operating profit by month" description="Months in the selected range.">
            <SignedBars data={rows} dataKey="profit" label="Operating profit" />
          </Panel>
          <Panel title="Margin vs target by month">
            <TrendChart unit="pct" data={rows} series={[{ key: "margin", label: "Margin on collections", color: FIN_VIZ.limeDeep, kind: "line" }, { key: "target", label: "Target", color: FIN_VIZ.reference, kind: "line", dashed: true }]} />
          </Panel>
        </div>
      ) : null}
      <Panel title="Monthly P&L" description="Choose a longer range (e.g. this financial year) to compare months.">
        <DataTable
          rows={months as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.period)}
          columns={[
            { key: "period", label: "Month" },
            { key: "netCollections", label: "Net collections", unit: "money" },
            { key: "eligibleCollections", label: "Eligible", unit: "money" },
            { key: "recognised", label: "Recognised", unit: "money" },
            { key: "platformRevenue", label: "Platform revenue", unit: "money" },
            { key: "totalExpenses", label: "Expenses", unit: "money" },
            { key: "operatingProfit", label: "Operating profit", unit: "money", render: (r) => <span className={(r.operatingProfit as number) < 0 ? "text-error" : ""}>{fmtValue(r.operatingProfit as number, "money")}</span> },
            { key: "collectionMargin", label: "Margin", unit: "pct" },
            { key: "targetPct", label: "Target", unit: "pct" },
            { key: "achieved", label: "Met?", align: "right" },
          ]}
          footer={["Total", fmtValue(n(t, "netCollections"), "money"), fmtValue(n(t, "eligibleCollections"), "money"), fmtValue(n(t, "recognised"), "money"), fmtValue(n(t, "platformRevenue"), "money"), fmtValue(n(t, "totalExpenses"), "money"), fmtValue(n(t, "operatingProfit"), "money"), fmtValue(t.collectionMargin as number | null, "pct"), fmtValue(t.targetPct as number | null, "pct"), String(t.achieved ?? "")]}
        />
      </Panel>
      <ul className="flex flex-col gap-1 text-xs text-muted-2">
        {pnl.report.definitions.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>
    </div>
  );
}
