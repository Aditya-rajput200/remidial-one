/**
 * Pure money arithmetic for billing. No I/O, no floats.
 *
 * Rounding policy (docs/fee-payment-system.md §3):
 *  - Amounts are integer paise. Percentages are basis points (1% = 100 bps).
 *  - applyBps rounds HALF-UP to the nearest paisa.
 *  - A split (teacher/platform) computes one side with applyBps and gives the
 *    other side the remainder, so the parts always sum to the whole exactly.
 *  - A package's revenue is spread over its classes by the largest-remainder
 *    rule: floor(R/n) each, plus one paisa for the first (R mod n) classes.
 *
 * Every function asserts integer inputs: a float reaching here is a bug
 * upstream, and silently rounding it would hide that bug in someone's fee.
 */

export const BPS_DENOMINATOR = 10_000;

function assertInt(name: string, value: number) {
  if (!Number.isSafeInteger(value)) throw new RangeError(`${name} must be a safe integer, got ${value}`);
}

function assertBps(name: string, bps: number) {
  assertInt(name, bps);
  if (bps < 0 || bps > BPS_DENOMINATOR) throw new RangeError(`${name} must be between 0 and 10000 bps, got ${bps}`);
}

/** amount × bps / 10000, rounded half-up (half away from zero for negatives). */
export function applyBps(amountMinor: number, bps: number): number {
  assertInt("amountMinor", amountMinor);
  assertBps("bps", bps);
  const sign = amountMinor < 0 ? -1 : 1;
  const abs = BigInt(Math.abs(amountMinor));
  const product = abs * BigInt(bps);
  const denom = BigInt(BPS_DENOMINATOR);
  const quotient = product / denom;
  const remainder = product % denom;
  const rounded = remainder * BigInt(2) >= denom ? quotient + BigInt(1) : quotient;
  return sign * Number(rounded);
}

/** "5%" -> 500. Accepts up to two decimals ("2.5" -> 250). */
export function percentToBps(percent: number | string): number {
  const text = String(percent).trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) throw new RangeError(`Not a valid percentage: ${percent}`);
  const [whole, frac = ""] = text.split(".");
  const bps = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  assertBps("percent", bps);
  return bps;
}

export function bpsToPercentLabel(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return frac === 0 ? `${whole}%` : `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}%`;
}

/** Rupees (number or "1,234.50") -> paise, exactly. */
export function rupeesToMinor(rupees: number | string): number {
  const text = String(rupees).replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new RangeError(`Not a valid rupee amount: ${rupees}`);
  const [whole, frac = ""] = text.split(".");
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  assertInt("rupees", minor);
  return minor;
}

// ---------------------------------------------------------------------------
// Discounts
// ---------------------------------------------------------------------------

export type DiscountInput = {
  /** Cycle default (single 0, weekly 200, monthly 500) or the plan's own. */
  cycleDiscountBps: number;
  promo?: {
    percentBps?: number | null;
    flatMinor?: number | null;
    maxDiscountMinor?: number | null;
    minOrderMinor?: number | null;
    /** Combine with the cycle discount; otherwise the larger one wins. */
    stackable: boolean;
  } | null;
  /** Tax rate in bps, applied to the discounted price. 0 = no tax. */
  taxRateBps?: number;
  /** True: the price already includes tax (tax is extracted). False: added on top. */
  pricesIncludeTax?: boolean;
};

export type PriceQuote = {
  basePriceMinor: number;
  cycleDiscountMinor: number;
  promoDiscountMinor: number;
  discountMinor: number;
  /** What the parent pays. */
  finalMinor: number;
  /** Tax contained in finalMinor. */
  taxMinor: number;
  /** finalMinor − taxMinor: the revenue that is split with the teacher. */
  netRevenueMinor: number;
  promoApplied: boolean;
  promoRejectedReason?: string;
};

/**
 * Discount Amount = Base × % / 100; Final = Base − Discount (the brief's
 * formula), with promo rules layered on top. The discount never exceeds the
 * base, so a price can't go negative.
 */
export function quotePrice(basePriceMinor: number, input: DiscountInput): PriceQuote {
  assertInt("basePriceMinor", basePriceMinor);
  if (basePriceMinor < 0) throw new RangeError("basePriceMinor must not be negative");

  const cycleDiscountMinor = applyBps(basePriceMinor, input.cycleDiscountBps);
  let promoDiscountMinor = 0;
  let promoApplied = false;
  let promoRejectedReason: string | undefined;

  const promo = input.promo;
  if (promo) {
    if (promo.minOrderMinor && basePriceMinor < promo.minOrderMinor) {
      promoRejectedReason = "MIN_ORDER";
    } else {
      // A promo applies to the price after the cycle discount when stacking,
      // and to the base otherwise.
      const promoBase = promo.stackable ? basePriceMinor - cycleDiscountMinor : basePriceMinor;
      let raw = 0;
      if (promo.percentBps) raw += applyBps(promoBase, promo.percentBps);
      if (promo.flatMinor) raw += promo.flatMinor;
      if (promo.maxDiscountMinor != null) raw = Math.min(raw, promo.maxDiscountMinor);
      promoDiscountMinor = Math.max(0, raw);
      promoApplied = promoDiscountMinor > 0;
    }
  }

  let appliedCycle = cycleDiscountMinor;
  let appliedPromo = promoDiscountMinor;
  if (promo && promoApplied && !promo.stackable) {
    // Not combinable: keep whichever saves the parent more.
    if (promoDiscountMinor >= cycleDiscountMinor) appliedCycle = 0;
    else {
      appliedPromo = 0;
      promoApplied = false;
      promoRejectedReason = "CYCLE_DISCOUNT_BETTER";
    }
  }

  const discountMinor = Math.min(basePriceMinor, appliedCycle + appliedPromo);
  // If the cap bit, take it off the promo first (the cycle discount is policy).
  if (appliedCycle + appliedPromo > basePriceMinor) appliedPromo = Math.max(0, basePriceMinor - appliedCycle);

  const discounted = basePriceMinor - discountMinor;
  const taxRateBps = input.taxRateBps ?? 0;
  let finalMinor = discounted;
  let taxMinor = 0;
  if (taxRateBps > 0) {
    if (input.pricesIncludeTax ?? true) {
      // tax = price × r / (1 + r), half-up, via integer math.
      const num = BigInt(discounted) * BigInt(taxRateBps);
      const den = BigInt(BPS_DENOMINATOR + taxRateBps);
      const q = num / den;
      taxMinor = Number((num % den) * BigInt(2) >= den ? q + BigInt(1) : q);
    } else {
      taxMinor = applyBps(discounted, taxRateBps);
      finalMinor = discounted + taxMinor;
    }
  }

  return {
    basePriceMinor,
    cycleDiscountMinor: appliedCycle,
    promoDiscountMinor: appliedPromo,
    discountMinor,
    finalMinor,
    taxMinor,
    netRevenueMinor: finalMinor - taxMinor,
    promoApplied,
    ...(promoRejectedReason ? { promoRejectedReason } : {}),
  };
}

// ---------------------------------------------------------------------------
// Revenue allocation and sharing
// ---------------------------------------------------------------------------

/**
 * The revenue recognised by the k-th (0-based) class consumed from a lot of
 * `classCount` classes worth `totalRevenueMinor`. Consumptions at or beyond
 * classCount (admin-granted extra credits) recognise nothing.
 */
export function allocatedRevenueForClass(totalRevenueMinor: number, classCount: number, index: number): number {
  assertInt("totalRevenueMinor", totalRevenueMinor);
  assertInt("classCount", classCount);
  assertInt("index", index);
  if (classCount <= 0 || index < 0 || index >= classCount || totalRevenueMinor <= 0) return 0;
  const base = Math.floor(totalRevenueMinor / classCount);
  const extra = totalRevenueMinor % classCount;
  return base + (index < extra ? 1 : 0);
}

/** Sum of the first `count` allocations — what `count` delivered classes have earned. */
export function recognisedRevenue(totalRevenueMinor: number, classCount: number, count: number): number {
  let sum = 0;
  for (let i = 0; i < Math.min(count, classCount); i += 1) sum += allocatedRevenueForClass(totalRevenueMinor, classCount, i);
  return sum;
}

export type RevenueSplit = { revenueMinor: number; teacherMinor: number; platformMinor: number; teacherShareBps: number };

/** Teacher share = revenue × bps (half-up); platform gets the exact remainder. */
export function splitRevenue(revenueMinor: number, teacherShareBps: number): RevenueSplit {
  const teacherMinor = applyBps(revenueMinor, teacherShareBps);
  return { revenueMinor, teacherMinor, platformMinor: revenueMinor - teacherMinor, teacherShareBps };
}

// ---------------------------------------------------------------------------
// Discount profitability preview (brief §6 "Financial Protection")
// ---------------------------------------------------------------------------

export type ProfitabilityEstimate = {
  finalMinor: number;
  teacherPayoutMinor: number;
  platformCommissionMinor: number;
  gatewayFeeMinor: number;
  otherDirectCostMinor: number;
  platformContributionMinor: number;
  /** Contribution as bps of the collection (can be negative). */
  contributionMarginBps: number;
  targetMarginBps: number;
  meetsTarget: boolean;
};

/**
 * Platform Contribution = Commission − Gateway − Other direct costs. An
 * estimate only: it never changes the teacher's share to compensate.
 */
export function estimateProfitability(args: {
  quote: PriceQuote;
  teacherShareBps: number;
  gatewayFeeBps: number;
  otherDirectCostBps: number;
  targetMarginBps: number;
}): ProfitabilityEstimate {
  const split = splitRevenue(args.quote.netRevenueMinor, args.teacherShareBps);
  const gatewayFeeMinor = applyBps(args.quote.finalMinor, args.gatewayFeeBps);
  const otherDirectCostMinor = applyBps(args.quote.finalMinor, args.otherDirectCostBps);
  const platformContributionMinor = split.platformMinor - gatewayFeeMinor - otherDirectCostMinor;
  const contributionMarginBps =
    args.quote.finalMinor > 0 ? Math.round((platformContributionMinor * BPS_DENOMINATOR) / args.quote.finalMinor) : 0;
  return {
    finalMinor: args.quote.finalMinor,
    teacherPayoutMinor: split.teacherMinor,
    platformCommissionMinor: split.platformMinor,
    gatewayFeeMinor,
    otherDirectCostMinor,
    platformContributionMinor,
    contributionMarginBps,
    targetMarginBps: args.targetMarginBps,
    meetsTarget: contributionMarginBps >= args.targetMarginBps,
  };
}

export function formatInr(minor: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: minor % 100 === 0 ? 0 : 2 }).format(minor / 100);
}
