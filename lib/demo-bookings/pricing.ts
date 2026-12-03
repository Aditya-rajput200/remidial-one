// Demo pricing engine — pure and client-safe (no server-only imports), so the
// admin settings page can preview the rule with the exact function the server
// charges with. Money is integer minor units (paise) throughout.
//
// The rule, all of it configurable in Admin → Enrollment & demos:
//   - The first demo costs `initialFeeMinor` and opens an allowance of
//     `includedDemos` demos (the first one included).
//   - While the allowance lasts, further demos cost nothing.
//   - After it, demos cost `additionalFeesMinor[k]` for the k-th extra demo,
//     the last entry repeating (so [10000, 20000] = ₹100 for the next one,
//     then ₹200 each), or are refused when `additionalAllowed` is off.
//   - `maxDemosPerLead` caps the total (null = no cap).
// A cancelled demo gives its place in the allowance back; a no-show doesn't.
// A refunded initial payment closes the allowance, so the next demo is
// charged as a fresh initial one.

export const DEMO_CURRENCIES = ["INR"] as const;

export type DemoPricingConfig = {
  active: boolean;
  currency: string;
  initialFeeMinor: number;
  includedDemos: number;
  additionalAllowed: boolean;
  additionalFeesMinor: number[];
  maxDemosPerLead: number | null;
};

export const DEFAULT_DEMO_PRICING: DemoPricingConfig = {
  active: true,
  currency: "INR",
  initialFeeMinor: 10_000,
  includedDemos: 2,
  additionalAllowed: true,
  additionalFeesMinor: [20_000],
  maxDemosPerLead: null,
};

export type DemoTier = "INITIAL" | "INCLUDED" | "ADDITIONAL";
export type DemoBookingStatusKey =
  | "PAYMENT_PENDING"
  | "AWAITING_COUNSELLOR"
  | "SCHEDULED"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW";

/** What the engine needs to know about a lead's earlier bookings. */
export type PriorBooking = {
  tier: DemoTier;
  status: DemoBookingStatusKey;
  feeMinor: number;
  paidAt: Date | string | null;
  refundedAt: Date | string | null;
};

export type DemoQuote =
  | {
      ok: true;
      tier: DemoTier;
      feeMinor: number;
      currency: string;
      /** Which demo this is for the student, counting only live ones (1-based). */
      demoNumber: number;
      /** Included demos left AFTER this booking (0 once the allowance is used). */
      includedRemainingAfter: number;
      /** Plain-language reason, shown to families and staff. */
      explanation: string;
    }
  | { ok: false; code: "INACTIVE" | "LIMIT_REACHED" | "NO_ADDITIONAL" | "MISCONFIGURED"; reason: string };

/** A booking that has been paid for, or never needed paying, and isn't refunded. */
function isSettled(b: PriorBooking): boolean {
  if (b.status === "PAYMENT_PENDING") return false;
  if (b.refundedAt) return false;
  return b.feeMinor === 0 || Boolean(b.paidAt);
}

/** Settled and still counting against the allowance (cancelled ones don't). */
function isLive(b: PriorBooking): boolean {
  return isSettled(b) && b.status !== "CANCELLED";
}

export type DemoUsage = {
  /** Demos that count: settled, not cancelled. */
  used: number;
  initialPaid: boolean;
  /** Allowance demos used (INITIAL + INCLUDED). */
  includedUsed: number;
  /** Left in the allowance (0 if the initial fee isn't paid yet). */
  includedRemaining: number;
  additionalUsed: number;
};

export function demoUsage(config: Pick<DemoPricingConfig, "includedDemos">, priors: PriorBooking[]): DemoUsage {
  const live = priors.filter(isLive);
  const initialPaid = priors.some((b) => b.tier === "INITIAL" && isSettled(b));
  const includedUsed = live.filter((b) => b.tier === "INITIAL" || b.tier === "INCLUDED").length;
  const additionalUsed = live.filter((b) => b.tier === "ADDITIONAL").length;
  return {
    used: live.length,
    initialPaid,
    includedUsed,
    includedRemaining: initialPaid ? Math.max(0, config.includedDemos - includedUsed) : 0,
    additionalUsed,
  };
}

export function formatMinorAmount(minor: number, currency = "INR"): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: minor % 100 === 0 ? 0 : 2 }).format(
    minor / 100,
  );
}

/**
 * Prices the NEXT demo for a lead. `priors` must exclude the booking being
 * priced (when re-pricing a pending booking on retry).
 */
export function quoteDemo(config: DemoPricingConfig, priors: PriorBooking[]): DemoQuote {
  if (!config.active) {
    return { ok: false, code: "INACTIVE", reason: "Demo booking is paused at the moment. Please contact us and we'll help you." };
  }
  if (!Number.isInteger(config.includedDemos) || config.includedDemos < 1) {
    return { ok: false, code: "MISCONFIGURED", reason: "Demo pricing isn't set up correctly. Please contact us." };
  }

  const usage = demoUsage(config, priors);
  if (config.maxDemosPerLead != null && usage.used >= config.maxDemosPerLead) {
    return {
      ok: false,
      code: "LIMIT_REACHED",
      reason: `You've used all ${config.maxDemosPerLead} demo${config.maxDemosPerLead === 1 ? "" : "s"} available. Our counsellor will help with the next step.`,
    };
  }

  const money = (m: number) => formatMinorAmount(m, config.currency);
  const demoNumber = usage.used + 1;

  if (!usage.initialPaid) {
    const fee = Math.max(0, config.initialFeeMinor);
    return {
      ok: true,
      tier: "INITIAL",
      feeMinor: fee,
      currency: config.currency,
      demoNumber,
      includedRemainingAfter: Math.max(0, config.includedDemos - usage.includedUsed - 1),
      explanation:
        config.includedDemos > 1
          ? `${fee > 0 ? money(fee) : "Free"} — covers ${config.includedDemos} demo classes, including this one.`
          : `${fee > 0 ? money(fee) : "Free"} for this demo class.`,
    };
  }

  if (usage.includedUsed < config.includedDemos) {
    const left = config.includedDemos - usage.includedUsed - 1;
    return {
      ok: true,
      tier: "INCLUDED",
      feeMinor: 0,
      currency: config.currency,
      demoNumber,
      includedRemainingAfter: left,
      explanation: `Included in your first demo payment${left > 0 ? ` (${left} more included after this)` : " (this is the last included demo)"}.`,
    };
  }

  if (!config.additionalAllowed) {
    return {
      ok: false,
      code: "NO_ADDITIONAL",
      reason: `All ${config.includedDemos} included demos have been used. Our counsellor will help you choose a plan.`,
    };
  }
  const fees = config.additionalFeesMinor.filter((f) => Number.isInteger(f) && f >= 0);
  if (fees.length === 0) {
    return { ok: false, code: "MISCONFIGURED", reason: "Additional demo pricing isn't set up. Please contact us." };
  }
  const fee = fees[Math.min(usage.additionalUsed, fees.length - 1)];
  return {
    ok: true,
    tier: "ADDITIONAL",
    feeMinor: fee,
    currency: config.currency,
    demoNumber,
    includedRemainingAfter: 0,
    explanation: `${fee > 0 ? money(fee) : "Free"} — an additional demo beyond the ${config.includedDemos} included ones.`,
  };
}

/** One-line summary of a config, e.g. for the audit log and the enrollment page. */
export function describePricing(config: DemoPricingConfig): string {
  if (!config.active) return "Demo booking is paused.";
  const money = (m: number) => (m > 0 ? formatMinorAmount(m, config.currency) : "free");
  const first = `First demo ${money(config.initialFeeMinor)}${config.includedDemos > 1 ? `, covering ${config.includedDemos} demos` : ""}.`;
  if (!config.additionalAllowed) return `${first} No further demos.`;
  const fees = config.additionalFeesMinor;
  const extra =
    fees.length <= 1
      ? `Each further demo ${money(fees[0] ?? 0)}.`
      : `Further demos ${fees.map(money).join(", then ")} each.`;
  const cap = config.maxDemosPerLead != null ? ` Up to ${config.maxDemosPerLead} demos per student.` : "";
  return `${first} ${extra}${cap}`;
}

export const DEMO_BOOKING_STATUS_LABEL: Record<DemoBookingStatusKey, string> = {
  PAYMENT_PENDING: "Payment pending",
  AWAITING_COUNSELLOR: "Paid · awaiting counsellor",
  SCHEDULED: "Demo scheduled",
  COMPLETED: "Demo completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "No show",
};

export const DEMO_TIER_LABEL: Record<DemoTier, string> = {
  INITIAL: "First demo (initial fee)",
  INCLUDED: "Included demo",
  ADDITIONAL: "Additional demo",
};

export function formatDemoBookingNumber(n: number): string {
  return `DB-${String(n).padStart(5, "0")}`;
}
