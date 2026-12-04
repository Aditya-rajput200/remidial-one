"use client";

// Recharts is heavy: every chart here is loaded through next/dynamic
// (./charts.ts) so the KPI tiles paint first.
// Colour by job (dataviz skill): one series → brand lime; teacher vs platform
// → categorical slots 1–2 (blue #2a78d6, orange #eb6834, validated on white);
// a target/reference is a dashed neutral. Never more than three series, never
// a second y-axis. Months with no records are gaps, not zeros.
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
  type TooltipValueType,
} from "recharts";
import { fmtValue, type Unit } from "@/components/admin/finance/ui";

export const FIN_VIZ = {
  lime: "#2fb201",
  limeDeep: "#248900",
  teacher: "#2a78d6",
  platform: "#eb6834",
  reference: "#8a8d84",
  negative: "#c2402f",
  grid: "#e6e7e0",
  axis: "#8a8d84",
};

export type Series = { key: string; label: string; color: string; dashed?: boolean; kind?: "bar" | "line" };
type Row = { label: string; [key: string]: unknown };

const axis = { tick: { fontSize: 11, fill: FIN_VIZ.axis }, axisLine: false, tickLine: false } as const;

function TipCard({ title, rows, unit, note }: { title: string; rows: { key: string; label: string; color: string; value: number | null }[]; unit: Unit; note?: string }) {
  return (
    <div className="min-w-[180px] rounded-xl border border-border bg-white px-3 py-2 text-xs shadow-lift">
      <p className="mb-1.5 font-medium text-muted">{title}</p>
      {note ? <p className="text-muted-2">{note}</p> : null}
      <ul className="flex flex-col gap-1">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: r.color }} aria-hidden />
            <span className="font-semibold tabular-nums text-ink">{fmtValue(r.value, unit)}</span>
            <span className="text-muted">{r.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function makeTooltip(series: Series[], unit: Unit) {
  return function Tip({ active, payload, label }: TooltipContentProps<TooltipValueType, string | number>) {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload as Row;
    if (row.hasData === false) return <TipCard title={String(label)} rows={[]} unit={unit} note="No financial records yet for this month." />;
    return (
      <TipCard
        title={String(label)}
        unit={unit}
        rows={series.map((s) => ({ key: s.key, label: s.label, color: s.color, value: (row[s.key] as number | null) ?? null }))}
      />
    );
  };
}

/** Every month is a gap (no records yet): say so instead of drawing empty axes. */
function NoHistory({ height }: { height: number }) {
  return (
    <div style={{ height }} className="flex w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-center">
      <p className="text-sm font-medium text-ink">No records in these months yet</p>
      <p className="max-w-xs text-xs text-muted">The chart fills in as payments, classes and expenses are recorded.</p>
    </div>
  );
}

const allGaps = (data: Row[]) => data.length > 0 && data.every((d) => d.hasData === false);

/** Bars and/or lines on one axis. `stacked` stacks the bar series. */
export function TrendChart({ data, series, unit = "money", stacked = false, height = 260, target }: { data: Row[]; series: Series[]; unit?: Unit; stacked?: boolean; height?: number; target?: number | null }) {
  if (allGaps(data)) return <NoHistory height={height} />;
  const rows = data.map((d) => (d.hasData === false ? { ...Object.fromEntries(series.map((s) => [s.key, null])), label: d.label, hasData: false } : d));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke={FIN_VIZ.grid} />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={12} />
          <YAxis {...axis} width={58} tickFormatter={(v: number) => fmtValue(v, unit, { compact: true })} />
          <Tooltip content={makeTooltip(series, unit)} cursor={{ fill: "rgba(10,10,10,0.04)" }} />
          {target !== undefined && target !== null ? <ReferenceLine y={target} stroke={FIN_VIZ.reference} strokeDasharray="5 4" /> : null}
          {series.map((s, i) =>
            (s.kind ?? "bar") === "bar" ? (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId={stacked ? "a" : undefined} radius={stacked && i < series.filter((x) => (x.kind ?? "bar") === "bar").length - 1 ? 0 : [4, 4, 0, 0]} maxBarSize={36} stroke="#fff" strokeWidth={stacked ? 1 : 0} animationDuration={700} />
            ) : (
              <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} dot={{ r: 3, strokeWidth: 2, fill: "#fff" }} activeDot={{ r: 5 }} connectNulls={false} type="monotone" animationDuration={800} />
            ),
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Single-series bars where negative values (a loss) are drawn in the negative tone. */
export function SignedBars({ data, dataKey, label, unit = "money", height = 260, target }: { data: Row[]; dataKey: string; label: string; unit?: Unit; height?: number; target?: number | null }) {
  if (allGaps(data)) return <NoHistory height={height} />;
  const series: Series[] = [{ key: dataKey, label, color: FIN_VIZ.lime }];
  const rows = data.map((d) => (d.hasData === false ? { ...d, [dataKey]: null } : d));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke={FIN_VIZ.grid} />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={12} />
          <YAxis {...axis} width={58} tickFormatter={(v: number) => fmtValue(v, unit, { compact: true })} />
          <Tooltip content={makeTooltip(series, unit)} cursor={{ fill: "rgba(10,10,10,0.04)" }} />
          <ReferenceLine y={0} stroke={FIN_VIZ.axis} />
          {target !== undefined && target !== null ? <ReferenceLine y={target} stroke={FIN_VIZ.reference} strokeDasharray="5 4" /> : null}
          <Bar dataKey={dataKey} name={label} radius={[4, 4, 4, 4]} maxBarSize={36} animationDuration={700}>
            {rows.map((r, i) => (
              <Cell key={i} fill={typeof r[dataKey] === "number" && (r[dataKey] as number) < 0 ? FIN_VIZ.negative : FIN_VIZ.lime} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
