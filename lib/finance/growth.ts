/**
 * Period-over-period comparison. Pure.
 *
 * Growth % = (current − previous) / |previous| × 100.
 * - previous = 0, current = 0  → 0%, "flat".
 * - previous = 0, current ≠ 0  → no percentage; label "New" (gain) or "N/A".
 * - previous < 0 (a loss)      → divided by |previous| so moving from −₹10k to
 *   −₹5k reads as +50% (an improvement), never a sign-flipped −50%.
 * `polarity` decides only the tone: "up-good" for revenue/profit, "up-bad"
 * for costs we want lower, "neutral" for expenses (an increase in spend is
 * not labelled good or bad by itself — the brief's rule).
 */
export type Polarity = "up-good" | "up-bad" | "neutral";

export type Comparison = {
  current: number;
  previous: number;
  diff: number;
  pct: number | null;
  label: "New" | "N/A" | null;
  direction: "up" | "down" | "flat";
  tone: "good" | "bad" | "neutral";
};

export function compare(current: number, previous: number, polarity: Polarity = "up-good"): Comparison {
  const diff = current - previous;
  const direction: Comparison["direction"] = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  let pct: number | null = null;
  let label: Comparison["label"] = null;
  if (previous === 0) {
    if (current === 0) pct = 0;
    else label = current > 0 ? "New" : "N/A";
  } else {
    pct = Math.round((diff / Math.abs(previous)) * 10_000) / 100;
  }
  let tone: Comparison["tone"] = "neutral";
  if (direction !== "flat" && polarity !== "neutral") {
    const upIsGood = polarity === "up-good";
    tone = (direction === "up") === upIsGood ? "good" : "bad";
  }
  return { current, previous, diff, pct, label, direction, tone };
}
