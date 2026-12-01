/** 0.4231 → "42%". */
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

/** Seconds → "45s", "3m 05s", "1h 02m". */
export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined) return "—";
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  const minutes = Math.floor(s / 60);
  if (minutes < 60) return `${minutes}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** Web Vital value for display: CLS unitless, the rest in ms / s. */
export function formatVital(name: string, value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (name === "CLS") return value.toFixed(2);
  return value >= 1000 ? `${(value / 1000).toFixed(1)}s` : `${Math.round(value)}ms`;
}

/**
 * Chart colours (dataviz skill: colour by job). One series → brand lime;
 * new vs returning → categorical slots 1–2 of the reference palette (blue,
 * orange; validated on light: CVD ΔE 24.7, normal ΔE 33.6, ≥3:1 contrast).
 * Status colours are reserved for Web Vitals ratings and always ship with an
 * icon + label. Kept here (not in VisitorCharts) so importing them doesn't
 * pull recharts into the page chunk.
 */
export const VIZ = {
  visits: "#248900",
  visitsFill: "#2fb201",
  bar: "#2fb201",
  newVisitors: "#2a78d6",
  returning: "#eb6834",
  surface: "#ffffff",
  grid: "#e1e0d9",
  axis: "#8a8d84",
  good: "#0ca30c",
  warning: "#fab219",
  critical: "#d03b3b",
};
