"use client";

import { useState, type CSSProperties } from "react";
import { Target, TrendingDown, TrendingUp } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { cn } from "@/lib/cn";
import type { buildOverview, buildTrends } from "@/lib/finance/overview";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { AlertList, BarList, DataTable, Delta, ErrorCard, fmtValue, KpiCard, Legend, PageSkeleton, fmtDate, Panel, SectionTitle, Segmented, Shimmer, type Unit } from "@/components/admin/finance/ui";
import { FIN_VIZ, SignedBars, TrendChart } from "@/components/admin/finance/charts";

type Overview = Awaited<ReturnType<typeof buildOverview>>;
type Trends = Awaited<ReturnType<typeof buildTrends>>;

const GROUPS: { key: "profit" | "revenue" | "costs" | "students"; title: string }[] = [
  { key: "profit", title: "Profitability" },
  { key: "revenue", title: "Revenue & collections" },
  { key: "costs", title: "Operating costs" },
  { key: "students", title: "Students" },
];

function TargetHero({ o }: { o: Overview }) {
  const t = o.target;
  const achieved = t.achieved;
  const actual = t.actualPct;
  const max = Math.max(t.targetPct * 1.6, actual ?? 0, 1);
  return (
    <div className="fin-rise relative overflow-hidden rounded-2xl border border-border bg-forest p-5 text-white sm:p-6">
      <div className="bg-grid-forest pointer-events-none absolute inset-0 opacity-60" aria-hidden />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10">
            <Target className="h-5 w-5 text-lime-ink" aria-hidden />
          </span>
          <div>
            <p className="text-sm text-forest-soft">Profit target · {o.range.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
              {actual === null ? "No collections yet" : `${fmtValue(actual, "pct")} margin`}
              <span className="ml-2 text-base font-normal text-forest-soft">vs {fmtValue(t.targetPct, "pct")} target</span>
            </p>
            <p className="mt-1 text-sm text-forest-soft">
              {achieved === null
                ? "The target is measured on eligible collections (net of refunds and tax); none were recorded in this range."
                : achieved
                  ? `Target met — ${fmtValue(t.gapMinor, "money")} above the ${fmtValue(t.targetAmountMinor, "money")} target profit.`
                  : `${fmtValue(Math.abs(t.gapMinor), "money")} short of the ${fmtValue(t.targetAmountMinor, "money")} target profit (${Math.abs(t.gapPts ?? 0).toFixed(1)} pts).`}
            </p>
          </div>
        </div>
        <div className="w-full max-w-sm">
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/10">
            <div className={cn("fin-bar h-3 rounded-full", achieved === false ? "bg-[#f08a6c]" : "bg-lime")} style={{ width: `${Math.max(0, Math.min(100, ((actual ?? 0) / max) * 100))}%` }} />
            <div className="absolute top-[-3px] h-[18px] w-0.5 rounded bg-white" style={{ left: `${(t.targetPct / max) * 100}%` }} aria-hidden />
          </div>
          <div className="mt-2 flex justify-between text-xs text-forest-soft">
            <span>Operating profit {fmtValue(t.actualProfitMinor, "money")}</span>
            <span className="inline-flex items-center gap-1">
              {achieved ? <TrendingUp className="h-3.5 w-3.5 text-lime-ink" aria-hidden /> : <TrendingDown className="h-3.5 w-3.5" aria-hidden />}
              {achieved === null ? "N/A" : achieved ? "On target" : "Below target"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function SplitPanel({ o }: { o: Overview }) {
  const s = o.split;
  const total = Math.max(1, s.teacherMinor + s.platformMinor);
  const tPct = (s.teacherMinor / total) * 100;
  return (
    <Panel title="Where recognised revenue went" description="Every delivered class splits into the teacher's share and RemedialOne's commission." index={2}>
      {s.recognisedMinor === 0 ? (
        <p className="text-sm text-muted">No classes were delivered against paid packages in this range.</p>
      ) : (
        <>
          <p className="text-3xl font-semibold tracking-tight tabular-nums text-ink">{fmtValue(s.recognisedMinor, "money")}</p>
          <div className="mt-4 flex h-4 w-full overflow-hidden rounded-full" role="img" aria-label={`Teacher ${tPct.toFixed(0)}%, platform ${(100 - tPct).toFixed(0)}%`}>
            <div className="fin-bar h-4" style={{ width: `${tPct}%`, backgroundColor: FIN_VIZ.teacher }} />
            <div className="h-4 w-0.5 bg-white" aria-hidden />
            <div className="fin-bar h-4 flex-1" style={{ backgroundColor: FIN_VIZ.platform, "--i": 3 } as CSSProperties} />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: FIN_VIZ.teacher }} aria-hidden /> Teacher share
              </dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-ink">
                {fmtValue(s.teacherMinor, "money")} <span className="text-xs font-normal text-muted-2">{tPct.toFixed(1)}%</span>
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: FIN_VIZ.platform }} aria-hidden /> Platform commission
              </dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-ink">
                {fmtValue(s.platformMinor, "money")} <span className="text-xs font-normal text-muted-2">{(100 - tPct).toFixed(1)}%</span>
              </dd>
            </div>
          </dl>
        </>
      )}
      {s.demoFeesMinor ? (
        <p className="mt-4 rounded-xl bg-surface px-3 py-2 text-xs text-muted">
          Plus {fmtValue(s.demoFeesMinor, "money")} in paid demo fees ({s.demoFeeTreatment === "PLATFORM" ? "counted as platform revenue, no teacher share" : "excluded from platform revenue by policy"}).
        </p>
      ) : null}
    </Panel>
  );
}

function TrendsSection() {
  const [months, setMonths] = useState<"6" | "12">("6");
  const { data, error, refresh } = useApi<Trends>(`/api/admin/finance/trends?months=${months}`, { keepPreviousData: true });
  const toggle = <Segmented label="Trend window" value={months} onChange={setMonths} options={[{ value: "6", label: "6 months" }, { value: "12", label: "12 months" }]} />;
  if (error) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <Shimmer className="h-[420px] rounded-2xl" />;
  const rows = data.series.map((s) => ({ ...s, label: s.label.replace(/ (\d{4})$/, " '$1").replace(/'(\d\d)(\d\d)$/, "'$2") }));
  return (
    <>
      <SectionTitle hint={toggle}>Monthly trends (actuals)</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Collections vs recognised revenue" description="Cash in, and revenue earned by delivering classes." action={<Legend items={[{ label: "Net collections", color: FIN_VIZ.lime }, { label: "Recognised", color: FIN_VIZ.teacher }]} />} index={0}>
          <TrendChart data={rows} series={[{ key: "netCollections", label: "Net collections", color: FIN_VIZ.lime }, { key: "recognised", label: "Recognised", color: FIN_VIZ.teacher, kind: "line" }]} />
        </Panel>
        <Panel title="Teacher share vs platform commission" action={<Legend items={[{ label: "Teacher", color: FIN_VIZ.teacher }, { label: "Platform", color: FIN_VIZ.platform }]} />} index={1}>
          <TrendChart stacked data={rows} series={[{ key: "teacherShare", label: "Teacher share", color: FIN_VIZ.teacher }, { key: "platformShare", label: "Platform commission", color: FIN_VIZ.platform }]} />
        </Panel>
        <Panel title="Operating profit" description="Platform revenue − operating expenses. Losses in red." index={2}>
          <SignedBars data={rows} dataKey="operatingProfit" label="Operating profit" />
        </Panel>
        <Panel title="Margin on collections vs target" action={<Legend items={[{ label: "Margin %", color: FIN_VIZ.lime }, { label: "Target %", color: FIN_VIZ.reference, dashed: true }]} />} index={3}>
          <TrendChart unit="pct" data={rows} series={[{ key: "collectionMarginPct", label: "Margin %", color: FIN_VIZ.limeDeep, kind: "line" }, { key: "targetPct", label: "Target %", color: FIN_VIZ.reference, kind: "line", dashed: true }]} />
        </Panel>
        <Panel title="Operating expenses" description="Salaries, marketing, gateway and all other costs." index={4}>
          <TrendChart data={rows} series={[{ key: "opex", label: "Operating expenses", color: FIN_VIZ.lime }]} />
        </Panel>
        <Panel title="Students" action={<Legend items={[{ label: "New", color: FIN_VIZ.lime }, { label: "Paying", color: FIN_VIZ.teacher }]} />} index={5}>
          <TrendChart unit="count" data={rows} series={[{ key: "newStudents", label: "New students", color: FIN_VIZ.lime }, { key: "payingStudents", label: "Paying students", color: FIN_VIZ.teacher, kind: "line" }]} />
        </Panel>
      </div>
      <Panel title={`Month on month: ${data.currentMonth} vs ${data.previousMonth ?? "—"}`} description="The current month is still in progress, so compare with care." className="mt-4" index={6}>
        <DataTable
          rows={data.table as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.key)}
          columns={[
            { key: "metric", label: "Metric" },
            { key: "current", label: data.currentMonth, align: "right", render: (r) => fmtValue(r.current as number, r.unit as Unit) },
            { key: "previous", label: data.previousMonth ?? "Previous", align: "right", render: (r) => fmtValue(r.previous as number, r.unit as Unit) },
            { key: "diff", label: "Difference", align: "right", render: (r) => `${(r.diff as number) > 0 ? "+" : (r.diff as number) < 0 ? "−" : ""}${fmtValue(Math.abs(r.diff as number), r.unit as Unit)}` },
            { key: "pct", label: "Change", align: "right", render: (r) => <Delta c={r as never} unit={r.unit as Unit} compact /> },
          ]}
        />
      </Panel>
    </>
  );
}

export default function FinanceOverviewPage() {
  const { qs } = useRangeQuery();
  const { data, error, refresh, isValidating } = useApi<Overview>(`/api/admin/finance/overview?${qs}`, { keepPreviousData: true });
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  return (
    <div className={cn("flex flex-col gap-4 transition-opacity", isValidating && "opacity-80")}>
      <TargetHero o={data} />
      {data.alerts.length ? (
        <Panel title="Needs attention" index={1}>
          <AlertList alerts={data.alerts} />
        </Panel>
      ) : null}
      {GROUPS.map((g) => (
        <div key={g.key}>
          <SectionTitle hint={g.key === "profit" ? `Compared with ${fmtDate(data.previous.fromKey)} – ${fmtDate(data.previous.toKey)}` : undefined}>{g.title}</SectionTitle>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {data.kpis
              .filter((k) => k.group === g.key)
              .map((k, i) => (
                <KpiCard key={k.key} kpi={k} index={i} emphasis={k.key === "operatingProfit" || k.key === "netCollections"} />
              ))}
          </div>
        </div>
      ))}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <SplitPanel o={data} />
        <Panel title="Expense mix" description={`Accrued operating expenses, ${data.range.label.toLowerCase()}.`} index={3}>
          <BarList rows={data.expenseMix.map((e) => ({ label: e.label, value: e.value }))} unit="money" empty="No expenses recorded in this range." />
        </Panel>
      </div>
      <TrendsSection />
      <p className="mt-2 text-xs leading-relaxed text-muted-2">{data.accountingBasis}</p>
    </div>
  );
}
