"use client";

// Recharts is large, so these are loaded with next/dynamic from
// VisitorOverviewPanel — tiles render first, charts fill in after.
// Colours: VIZ in ./format.ts.
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
  type TooltipValueType,
} from "recharts";
import type { DailyPoint } from "@/lib/analytics/visitors/queries";
import { VIZ } from "@/components/admin/analytics/format";

function shortDate(key: string): string {
  const date = new Date(`${key}T00:00:00+05:30`);
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function longDate(key: string): string {
  const date = new Date(`${key}T00:00:00+05:30`);
  return date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

type Row = { key: string; label: string; color: string; value: number };

function TooltipCard({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <div className="min-w-[160px] rounded-xl border border-border bg-white px-3 py-2 text-xs shadow-card">
      <p className="mb-1.5 font-medium text-muted">{title}</p>
      <ul className="flex flex-col gap-1">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-2">
            <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: row.color }} aria-hidden />
            <span className="font-semibold text-ink tabular-nums">{row.value.toLocaleString("en-IN")}</span>
            <span className="text-muted">{row.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const axisProps = {
  tick: { fontSize: 12, fill: VIZ.axis },
  axisLine: false,
  tickLine: false,
} as const;

/** Daily visits (sessions), one series with a crosshair tooltip that also shows pageviews. */
export function DailyVisitsChart({ data }: { data: DailyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="visits-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={VIZ.visitsFill} stopOpacity={0.22} />
            <stop offset="100%" stopColor={VIZ.visitsFill} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={VIZ.grid} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} {...axisProps} />
        <YAxis allowDecimals={false} width={44} {...axisProps} />
        <Tooltip
          cursor={{ stroke: VIZ.axis, strokeDasharray: "3 3" }}
          content={({ active, payload, label }: TooltipContentProps<TooltipValueType, string | number>) => {
            if (!active || !payload?.length) return null;
            const point = payload[0].payload as DailyPoint;
            return (
              <TooltipCard
                title={longDate(String(label))}
                rows={[
                  { key: "s", label: "visits", color: VIZ.visits, value: point.sessions },
                  { key: "v", label: "visitors", color: VIZ.axis, value: point.visitors },
                  { key: "p", label: "pageviews", color: VIZ.axis, value: point.pageviews },
                ]}
              />
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="sessions"
          name="Visits"
          stroke={VIZ.visits}
          strokeWidth={2}
          fill="url(#visits-fill)"
          dot={false}
          activeDot={{ r: 4, fill: VIZ.visits, stroke: VIZ.surface, strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** New vs returning visitors per day, stacked (they sum to that day's visitors). */
export function NewReturningChart({ data }: { data: DailyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="20%">
        <CartesianGrid stroke={VIZ.grid} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} {...axisProps} />
        <YAxis allowDecimals={false} width={44} {...axisProps} />
        <Tooltip
          cursor={{ fill: "rgba(11,11,11,0.04)" }}
          content={({ active, payload, label }: TooltipContentProps<TooltipValueType, string | number>) => {
            if (!active || !payload?.length) return null;
            const point = payload[0].payload as DailyPoint;
            return (
              <TooltipCard
                title={longDate(String(label))}
                rows={[
                  { key: "n", label: "new", color: VIZ.newVisitors, value: point.newVisitors },
                  { key: "r", label: "returning", color: VIZ.returning, value: point.returningVisitors },
                ]}
              />
            );
          }}
        />
        {/* 2px surface stroke = the gap between stacked segments. */}
        <Bar dataKey="newVisitors" name="New" stackId="v" fill={VIZ.newVisitors} stroke={VIZ.surface} strokeWidth={2} />
        <Bar
          dataKey="returningVisitors"
          name="Returning"
          stackId="v"
          fill={VIZ.returning}
          stroke={VIZ.surface}
          strokeWidth={2}
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
