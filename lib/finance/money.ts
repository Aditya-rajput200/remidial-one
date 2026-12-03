/**
 * Money primitives for the business-analytics layer. Client-safe and pure.
 *
 * Rules (docs/business-finance-analytics.md §3):
 * - Money is integer paise. Never a float, never a Decimal string.
 * - Percentages that touch money are basis points (1% = 100 bps).
 * - applyBps rounds half away from zero to the nearest paisa, in BigInt so
 *   large amounts × 10 000 can't overflow Number's 2^53.
 * - A split always sums back exactly: platform = total − teacher.
 * - Ratios shown on screen (margins, growth, conversion) are plain numbers
 *   rounded to 2 dp. They are display values only — no money is ever derived
 *   from a ratio.
 */

export const BPS = 10_000;

/** amount × bps / 10 000, rounded half away from zero. */
export function applyBps(amountMinor: number, bps: number): number {
  assertInt(amountMinor, "amount");
  assertInt(bps, "bps");
  const product = BigInt(amountMinor) * BigInt(bps);
  const negative = product < BigInt(0);
  const abs = negative ? -product : product;
  const rounded = (abs + BigInt(BPS / 2)) / BigInt(BPS);
  return Number(negative ? -rounded : rounded);
}

/** Splits revenue into teacher / platform shares that always sum to the revenue. */
export function splitShare(revenueMinor: number, teacherShareBps: number): { teacherMinor: number; platformMinor: number } {
  const teacherMinor = applyBps(revenueMinor, teacherShareBps);
  return { teacherMinor, platformMinor: revenueMinor - teacherMinor };
}

/**
 * Largest-remainder allocation: `n` slices of `total` that sum exactly to it.
 * The first `total mod n` slices carry the extra paisa.
 */
export function allocateEvenly(totalMinor: number, n: number): number[] {
  assertInt(totalMinor, "total");
  if (!Number.isInteger(n) || n <= 0) return [];
  const base = Math.trunc(totalMinor / n);
  const remainder = totalMinor - base * n;
  const step = remainder >= 0 ? 1 : -1;
  return Array.from({ length: n }, (_, i) => base + (i < Math.abs(remainder) ? step : 0));
}

/** num / den × 100 rounded to 2 dp, or null when the denominator is 0. */
export function percentOf(num: number, den: number): number | null {
  if (!den) return null;
  return Math.round((num / den) * 10_000) / 100;
}

/** num / den rounded to whole paise (for CPL / CAC), or null when den is 0. */
export function divideMinor(num: number, den: number): number | null {
  if (!den) return null;
  return Math.round(num / den);
}

/** Plain ratio to 2 dp (ROAS "3.25x"), or null when den is 0. */
export function ratio(num: number, den: number): number | null {
  if (!den) return null;
  return Math.round((num / den) * 100) / 100;
}

/**
 * "1,234.50" / "₹1234" / "1234.5" → paise, parsed as a string so 0.1 + 0.2
 * never enters the picture. Returns null for anything that isn't a plain
 * amount with at most two decimals.
 */
export function parseRupeesToPaise(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const text = String(input).replace(/[₹,\s]/g, "").trim();
  if (!text) return null;
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const [, sign, rupees, paise = ""] = match;
  const value = Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
  if (!Number.isSafeInteger(value)) return null;
  return sign ? -value : value;
}

/** Paise → "1234.50" for an input box. */
export function paiseToInput(minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return "";
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const text = `${Math.floor(abs / 100)}${abs % 100 ? `.${String(abs % 100).padStart(2, "0")}` : ""}`;
  return negative ? `-${text}` : text;
}

const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,23,456 (whole rupees) or with paise when `exact`. */
export function formatINR(minor: number | null | undefined, opts: { exact?: boolean } = {}): string {
  if (minor === null || minor === undefined) return "—";
  return (opts.exact ? inr2 : inr0).format(minor / 100);
}

/** Indian compact notation: ₹950, ₹12.4K, ₹3.2L, ₹1.05Cr. */
export function formatINRCompact(minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return "—";
  const rupees = minor / 100;
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? "−" : "";
  if (abs >= 1e7) return `${sign}₹${trim(abs / 1e7)}Cr`;
  if (abs >= 1e5) return `${sign}₹${trim(abs / 1e5)}L`;
  if (abs >= 1e3) return `${sign}₹${trim(abs / 1e3)}K`;
  return `${sign}₹${Math.round(abs)}`;
}

function trim(value: number): string {
  return value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1).replace(/\.0$/, "") : value.toFixed(2).replace(/\.?0+$/, "");
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(digits).replace(/\.0+$/, "")}%`;
}

function assertInt(value: number, label: string) {
  if (!Number.isSafeInteger(value)) throw new RangeError(`${label} must be a safe integer (paise / bps), got ${value}`);
}
