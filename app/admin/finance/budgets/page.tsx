"use client";

import { useMemo, useState } from "react";
import { FlaskConical, RotateCcw, Save } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { useUrlState } from "@/lib/client/useUrlState";
import { cn } from "@/lib/cn";
import { fetchWithToast } from "@/lib/toast";
import { monthKeyOf, monthLabel, shiftMonthKey } from "@/lib/finance/periods";
import { runForecast, type ForecastInput } from "@/lib/finance/forecast";
import type { budgetVsActual } from "@/lib/finance/budgets";
import { ErrorCard, Field, fmtValue, GhostButton, InfoTip, Meter, MoneyInput, PageSkeleton, Panel, PrimaryButton, Segmented, Shimmer, Stat, TextInput, useCountUp } from "@/components/admin/finance/ui";

type Budget = Awaited<ReturnType<typeof budgetVsActual>>;
type Defaults = { months: string[]; input: ForecastInput; basis: Record<string, string> };

function BudgetTab() {
  const { get, set } = useUrlState();
  const { can } = usePermissions();
  const month = get("month", monthKeyOf(new Date()));
  const { data, error, refresh } = useApi<Budget>(`/api/admin/finance/budgets?month=${month}`, { keepPreviousData: true });
  const [draft, setDraft] = useState<Record<string, number | null>>({});
  const [draftFor, setDraftFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (data && draftFor !== `${data.month}:${data.totals.plannedMinor}`) {
    setDraftFor(`${data.month}:${data.totals.plannedMinor}`);
    setDraft(Object.fromEntries(data.lines.map((l) => [l.group, l.hasBudget ? l.plannedMinor : null])));
  }
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const manage = can("finance.manage");
  const dirty = data.lines.some((l) => (draft[l.group] ?? null) !== (l.hasBudget ? l.plannedMinor : null));
  const save = async () => {
    setBusy(true);
    const lines = data.lines.filter((l) => draft[l.group] !== null && draft[l.group] !== undefined).map((l) => ({ group: l.group, plannedMinor: draft[l.group] ?? 0, notes: l.notes }));
    const res = await fetchWithToast("/api/admin/finance/budgets", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ periodMonth: month, lines }) }, { error: "Couldn't save the budget", success: `Budget for ${monthLabel(month)} saved` });
    setBusy(false);
    if (res) invalidateApi("/api/admin/finance/budgets");
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <GhostButton className="h-9 px-3" onClick={() => set({ month: shiftMonthKey(month, -1) })} aria-label="Previous month">‹</GhostButton>
        <TextInput type="month" aria-label="Budget month" className="w-44" value={month} onChange={(e) => e.target.value && set({ month: e.target.value })} />
        <GhostButton className="h-9 px-3" onClick={() => set({ month: shiftMonthKey(month, 1) })} aria-label="Next month">›</GhostButton>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Panel index={0}><Stat label="Planned" value={fmtValue(data.totals.plannedMinor, "money")} /></Panel>
        <Panel index={1}><Stat label="Actual" value={fmtValue(data.totals.actualMinor, "money")} /></Panel>
        <Panel index={2}><Stat label="Remaining" value={fmtValue(data.totals.remainingMinor, "money")} tone={data.totals.remainingMinor < 0 ? "bad" : undefined} /></Panel>
        <Panel index={3}><Stat label="Used" value={fmtValue(data.totals.utilisationPct, "pct")} sub={`Gateway charges ${fmtValue(data.gatewayActualMinor, "money")} (not budgeted)`} /></Panel>
      </div>
      <Panel
        title={`Budget vs actual · ${monthLabel(month)}`}
        description="Actuals are accrued: expenses by expense date, salaries from payroll."
        action={manage ? <PrimaryButton busy={busy} disabled={!dirty} onClick={save}><Save className="h-4 w-4" aria-hidden /> Save budget</PrimaryButton> : null}
      >
        <ul className="flex flex-col divide-y divide-border">
          {data.lines.map((l) => {
            const planned = draft[l.group] ?? 0;
            const over = l.actualMinor > planned && planned > 0;
            const near = !over && planned > 0 && l.actualMinor >= planned * 0.85;
            return (
              <li key={l.group} className="grid grid-cols-1 items-center gap-3 py-3 sm:grid-cols-[180px_160px_1fr_150px]">
                <span className="text-sm font-medium text-ink">{l.label}</span>
                {manage ? <MoneyInput aria-label={`${l.label} budget`} value={draft[l.group] ?? null} onChange={(v) => setDraft((d) => ({ ...d, [l.group]: v }))} placeholder="No budget" /> : <span className="text-sm tabular-nums">{l.hasBudget ? fmtValue(l.plannedMinor, "money") : "No budget"}</span>}
                <Meter value={l.actualMinor} max={Math.max(planned, 1)} tone={over ? "bad" : near ? "warn" : "lime"} label={`${l.label} used`} />
                <span className={cn("text-right text-sm tabular-nums", over ? "font-semibold text-error" : "text-ink")}>
                  {fmtValue(l.actualMinor, "money")}
                  <span className="ml-1 text-xs font-normal text-muted-2">{planned ? (over ? `${fmtValue(l.actualMinor - planned, "money")} over` : `${fmtValue(planned - l.actualMinor, "money")} left`) : "spent"}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

const FIELDS: { key: keyof ForecastInput; label: string; kind: "count" | "money" | "pct" }[] = [
  { key: "expectedLeads", label: "Expected leads", kind: "count" },
  { key: "conversionBps", label: "Lead → student conversion", kind: "pct" },
  { key: "activeStudents", label: "Active students", kind: "count" },
  { key: "renewalBps", label: "Renewal rate", kind: "pct" },
  { key: "avgPackageValueMinor", label: "Average package value", kind: "money" },
  { key: "expectedCompletedClasses", label: "Completed classes", kind: "count" },
  { key: "avgRevenuePerClassMinor", label: "Revenue per class", kind: "money" },
  { key: "teacherShareBps", label: "Teacher share", kind: "pct" },
  { key: "marketingBudgetMinor", label: "Marketing budget", kind: "money" },
  { key: "salariesMinor", label: "Salaries", kind: "money" },
  { key: "otherFixedMinor", label: "Other fixed costs", kind: "money" },
  { key: "gatewayBps", label: "Gateway charges (% of collections)", kind: "pct" },
  { key: "targetBps", label: "Profit target", kind: "pct" },
];

function Animated({ value, unit }: { value: number | null; unit: "money" | "count" | "pct" }) {
  const v = useCountUp(value, 450);
  return <>{fmtValue(v, unit)}</>;
}

function ForecastTab() {
  const { data, error } = useApi<Defaults>("/api/admin/finance/forecast");
  const [input, setInput] = useState<ForecastInput | null>(null);
  if (data && !input) setInput(data.input);
  const result = useMemo(() => (input ? runForecast(input) : null), [input]);
  if (error) return <ErrorCard error={error} />;
  if (!data || !input || !result) return <Shimmer className="h-96 rounded-2xl" />;
  const up = (k: keyof ForecastInput, v: number | null) => setInput((i) => (i ? { ...i, [k]: v ?? 0 } : i));
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Panel
        title="Assumptions"
        description={`Pre-filled from ${monthLabel(data.months[0])} – ${monthLabel(data.months[data.months.length - 1])} actuals. Change any of them; nothing is saved.`}
        action={<GhostButton className="h-9" onClick={() => setInput(data.input)}><RotateCcw className="h-4 w-4" aria-hidden /> Reset</GhostButton>}
        className="lg:col-span-3"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={<span className="inline-flex items-center gap-1">{data.basis[f.key] ? <InfoTip label="Where this default comes from">{data.basis[f.key]}</InfoTip> : null}{data.basis[f.key] ?? ""}</span>}>
              {f.kind === "money" ? (
                <MoneyInput value={input[f.key] as number} onChange={(v) => up(f.key, v)} />
              ) : f.kind === "pct" ? (
                <div className="relative">
                  <TextInput type="number" step="0.01" min={0} max={100} value={((input[f.key] as number) / 100).toString()} onChange={(e) => up(f.key, Math.round(Number(e.target.value || 0) * 100))} className="pr-8" />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-2">%</span>
                </div>
              ) : (
                <TextInput type="number" min={0} value={String(input[f.key] ?? 0)} onChange={(e) => up(f.key, Math.max(0, Math.floor(Number(e.target.value || 0))))} />
              )}
            </Field>
          ))}
        </div>
      </Panel>
      <div className="flex flex-col gap-4 lg:col-span-2">
        <div className="fin-rise relative overflow-hidden rounded-2xl border border-dashed border-[#2a78d6]/40 bg-[#f3f8fe] p-5 sm:p-6">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#1d5fae]">
            <FlaskConical className="h-3.5 w-3.5" aria-hidden /> Forecast · not actuals
          </p>
          <p className="mt-4 text-sm text-muted">Projected operating profit (one month)</p>
          <p className={cn("mt-1 text-3xl font-semibold tracking-tight tabular-nums", result.operatingProfitMinor < 0 ? "text-error" : "text-ink")}>
            <Animated value={result.operatingProfitMinor} unit="money" />
          </p>
          <p className="mt-1 text-sm text-muted">
            Margin <Animated value={result.collectionMarginPct} unit="pct" /> vs target {fmtValue(input.targetBps / 100, "pct")} ·{" "}
            <span className={result.meetsTarget ? "font-medium text-success" : result.meetsTarget === false ? "font-medium text-error" : ""}>{result.meetsTarget === null ? "no collections" : result.meetsTarget ? "meets target" : "below target"}</span>
          </p>
        </div>
        <Panel title="How it adds up">
          <dl className="flex flex-col gap-2 text-sm">
            {[
              ["New students", result.newStudents, "count", "leads × conversion"],
              ["Renewals", result.renewals, "count", "active × renewal rate"],
              ["Collections", result.collectionsMinor, "money", "(new + renewals) × package value"],
              ["Recognised revenue", result.recognisedRevenueMinor, "money", "classes × revenue per class"],
              ["Teacher share", result.teacherShareMinor, "money", "recognised × teacher share"],
              ["Platform revenue", result.platformRevenueMinor, "money", "recognised − teacher share"],
              ["Gateway charges", result.gatewayMinor, "money", "collections × gateway %"],
              ["Operating expenses", result.expensesMinor, "money", "marketing + salaries + fixed + gateway"],
              ["Target profit", result.targetAmountMinor, "money", "collections × target %"],
            ].map(([label, value, unit, formula]) => (
              <div key={label as string} className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">
                  {label as string} <span className="text-xs text-muted-2">({formula as string})</span>
                </dt>
                <dd className="font-medium tabular-nums text-ink"><Animated value={value as number} unit={unit as "money" | "count"} /></dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </div>
  );
}

export default function FinanceBudgetsPage() {
  const { get, set } = useUrlState();
  const tab = get("tab", "budget") as "budget" | "forecast";
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Segmented label="Planning view" value={tab} onChange={(v) => set({ tab: v === "budget" ? null : v })} options={[{ value: "budget", label: "Budget vs actual" }, { value: "forecast", label: "Forecast" }]} />
      </div>
      {tab === "budget" ? <BudgetTab /> : <ForecastTab />}
    </div>
  );
}
