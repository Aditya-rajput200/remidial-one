import { describe, expect, it } from "vitest";
import { DEFAULT_DEMO_PRICING, demoUsage, describePricing, quoteDemo, type DemoPricingConfig, type PriorBooking } from "../pricing";

const cfg = (over: Partial<DemoPricingConfig> = {}): DemoPricingConfig => ({
  active: true,
  currency: "INR",
  initialFeeMinor: 10_000,
  includedDemos: 2,
  additionalAllowed: true,
  additionalFeesMinor: [20_000],
  maxDemosPerLead: null,
  ...over,
});

const paid = (tier: PriorBooking["tier"], feeMinor: number, status: PriorBooking["status"] = "COMPLETED"): PriorBooking => ({
  tier,
  status,
  feeMinor,
  paidAt: feeMinor > 0 ? new Date() : null,
  refundedAt: null,
});

describe("quoteDemo — the brief's example (₹100 initial, 2 included, ₹200 additional)", () => {
  it("charges ₹100 for the first demo", () => {
    const q = quoteDemo(cfg(), []);
    expect(q).toMatchObject({ ok: true, tier: "INITIAL", feeMinor: 10_000, demoNumber: 1, includedRemainingAfter: 1 });
  });

  it("covers the second demo with the initial payment", () => {
    const q = quoteDemo(cfg(), [paid("INITIAL", 10_000)]);
    expect(q).toMatchObject({ ok: true, tier: "INCLUDED", feeMinor: 0, demoNumber: 2, includedRemainingAfter: 0 });
  });

  it("charges the configured ₹200 for the third and later demos", () => {
    const priors = [paid("INITIAL", 10_000), paid("INCLUDED", 0)];
    expect(quoteDemo(cfg(), priors)).toMatchObject({ ok: true, tier: "ADDITIONAL", feeMinor: 20_000, demoNumber: 3 });
    expect(quoteDemo(cfg(), [...priors, paid("ADDITIONAL", 20_000)])).toMatchObject({ tier: "ADDITIONAL", feeMinor: 20_000, demoNumber: 4 });
  });

  it("follows a changed config immediately (fees and allowance)", () => {
    const priors = [paid("INITIAL", 10_000), paid("INCLUDED", 0)];
    expect(quoteDemo(cfg({ additionalFeesMinor: [15_000] }), priors)).toMatchObject({ feeMinor: 15_000 });
    expect(quoteDemo(cfg({ includedDemos: 3 }), priors)).toMatchObject({ tier: "INCLUDED", feeMinor: 0 });
    expect(quoteDemo(cfg({ initialFeeMinor: 25_000 }), [])).toMatchObject({ feeMinor: 25_000 });
  });
});

describe("quoteDemo — rules", () => {
  it("does not assume every additional demo costs the same: uses the per-step schedule, last one repeating", () => {
    const base = [paid("INITIAL", 10_000), paid("INCLUDED", 0)];
    const c = cfg({ additionalFeesMinor: [10_000, 20_000] });
    expect(quoteDemo(c, base)).toMatchObject({ feeMinor: 10_000 });
    expect(quoteDemo(c, [...base, paid("ADDITIONAL", 10_000)])).toMatchObject({ feeMinor: 20_000 });
    expect(quoteDemo(c, [...base, paid("ADDITIONAL", 10_000), paid("ADDITIONAL", 20_000)])).toMatchObject({ feeMinor: 20_000 });
  });

  it("an unpaid booking opens nothing: the next booking is still the initial one", () => {
    const unpaid: PriorBooking = { tier: "INITIAL", status: "PAYMENT_PENDING", feeMinor: 10_000, paidAt: null, refundedAt: null };
    expect(quoteDemo(cfg(), [unpaid])).toMatchObject({ tier: "INITIAL", feeMinor: 10_000 });
  });

  it("a cancelled included demo gives its place back; a no-show doesn't", () => {
    const init = paid("INITIAL", 10_000);
    expect(quoteDemo(cfg(), [init, paid("INCLUDED", 0, "CANCELLED")])).toMatchObject({ tier: "INCLUDED", feeMinor: 0 });
    expect(quoteDemo(cfg(), [init, paid("INCLUDED", 0, "NO_SHOW")])).toMatchObject({ tier: "ADDITIONAL", feeMinor: 20_000 });
  });

  it("a cancelled but paid initial booking still opens the allowance", () => {
    expect(quoteDemo(cfg(), [paid("INITIAL", 10_000, "CANCELLED")])).toMatchObject({ tier: "INCLUDED", feeMinor: 0, includedRemainingAfter: 1 });
  });

  it("a refunded initial payment closes the allowance", () => {
    const refunded: PriorBooking = { ...paid("INITIAL", 10_000, "CANCELLED"), refundedAt: new Date() };
    expect(quoteDemo(cfg(), [refunded])).toMatchObject({ tier: "INITIAL", feeMinor: 10_000 });
  });

  it("refuses when paused, when extras are off, at the cap, or when misconfigured", () => {
    expect(quoteDemo(cfg({ active: false }), [])).toMatchObject({ ok: false, code: "INACTIVE" });
    const used = [paid("INITIAL", 10_000), paid("INCLUDED", 0)];
    expect(quoteDemo(cfg({ additionalAllowed: false }), used)).toMatchObject({ ok: false, code: "NO_ADDITIONAL" });
    expect(quoteDemo(cfg({ maxDemosPerLead: 2 }), used)).toMatchObject({ ok: false, code: "LIMIT_REACHED" });
    expect(quoteDemo(cfg({ additionalFeesMinor: [] }), used)).toMatchObject({ ok: false, code: "MISCONFIGURED" });
    expect(quoteDemo(cfg({ includedDemos: 0 }), [])).toMatchObject({ ok: false, code: "MISCONFIGURED" });
  });

  it("a free initial fee makes the bundle free and still counts it", () => {
    const c = cfg({ initialFeeMinor: 0 });
    expect(quoteDemo(c, [])).toMatchObject({ tier: "INITIAL", feeMinor: 0 });
    const free: PriorBooking = { tier: "INITIAL", status: "AWAITING_COUNSELLOR", feeMinor: 0, paidAt: null, refundedAt: null };
    expect(quoteDemo(c, [free])).toMatchObject({ tier: "INCLUDED", feeMinor: 0 });
  });

  it("includedDemos = 1 means extras start at the second demo", () => {
    expect(quoteDemo(cfg({ includedDemos: 1 }), [paid("INITIAL", 10_000)])).toMatchObject({ tier: "ADDITIONAL", feeMinor: 20_000 });
  });
});

describe("demoUsage / describePricing", () => {
  it("reports used and remaining", () => {
    const u = demoUsage(cfg(), [paid("INITIAL", 10_000), paid("INCLUDED", 0, "CANCELLED")]);
    expect(u).toEqual({ used: 1, initialPaid: true, includedUsed: 1, includedRemaining: 1, additionalUsed: 0 });
    expect(demoUsage(cfg(), []).includedRemaining).toBe(0);
  });

  it("describes the default config in plain words", () => {
    expect(describePricing(DEFAULT_DEMO_PRICING)).toBe("First demo ₹100, covering 2 demos. Each further demo ₹200.");
  });
});
