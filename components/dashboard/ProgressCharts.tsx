"use client";

// Split out of app/student/progress/page.tsx so recharts (a large library)
// loads lazily via next/dynamic — the page's stats render immediately and the
// charts fill in once their chunk arrives.
import { ResponsiveContainer, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, BarChart, Bar } from "recharts";

const CHART_COLORS = {
  lime: "#2fb201",
  limeDeep: "#248900",
  muted: "#8a8d84",
  border: "#e6e7e0",
};

export function ScoreTrendChart({ data }: { data: { date: string; rating: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid stroke={CHART_COLORS.border} vertical={false} />
        <XAxis dataKey="date" tick={{ fontSize: 12, fill: CHART_COLORS.muted }} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 10]} tick={{ fontSize: 12, fill: CHART_COLORS.muted }} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={{ borderRadius: 12, border: `1px solid ${CHART_COLORS.border}`, fontSize: 13 }}
          formatter={(value) => [`${value}/10`, "Score"]}
        />
        <Line
          type="monotone"
          dataKey="rating"
          stroke={CHART_COLORS.limeDeep}
          strokeWidth={2.5}
          dot={{ r: 4, fill: CHART_COLORS.limeDeep }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function SubjectScoreChart({ data }: { data: { name: string; average: number; count: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid stroke={CHART_COLORS.border} vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 12, fill: CHART_COLORS.muted }} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 10]} tick={{ fontSize: 12, fill: CHART_COLORS.muted }} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={{ borderRadius: 12, border: `1px solid ${CHART_COLORS.border}`, fontSize: 13 }}
          formatter={(value, _name, item) => [`${value}/10 (${item.payload.count} sessions)`, "Average"]}
        />
        <Bar dataKey="average" fill={CHART_COLORS.lime} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
