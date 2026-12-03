import { describe, expect, it } from "vitest";
import {
  allocatedRevenueForClass,
  applyBps,
  estimateProfitability,
  percentToBps,
  quotePrice,
  recognisedRevenue,
  rupeesToMinor,
  splitRevenue,
} from "../money";
import { DEFAULT_BILLING_POLICY, effectiveCycleDiscountBps, normalizeBillingPolicy } from "../policy";

const R = (rupees: number) => rupees * 100;

describe("applyBps rounding", () => {
  it("rounds half-up to the paisa", () => {
    expect(applyBps(1, 5000)).toBe(1); // 0.5 -> 1
    expect(applyBps(3, 5000)).toBe(2); // 1.5 -> 2
    expect(applyBps(1, 4999)).toBe(0); // 0.4999 -> 0
    expect(applyBps(-3, 5000)).toBe(-2); // symmetric for reversals
  });
  it("rejects floats and out-of-range bps", () => {
    expect(() => applyBps(10.5, 100)).toThrow();
    expect(() => applyBps(100, 10_001)).toThrow();
    expect(() => applyBps(100, -1)).toThrow();
  });
  it("is exact for very large amounts", () => {
    expect(applyBps(9_007_199_254_740_000, 7000)).toBe(6_305_039_478_318_000);
  });
});

describe("parsing", () => {
  it("converts rupees and percentages without float error", () => {
    expect(rupeesToMinor("1,234.5")).toBe(123450);
    expect(rupeesToMinor(0.1)).toBe(10);
    expect(rupeesToMinor("₹ 2,450")).toBe(245000);
    expect(percentToBps("2")).toBe(200);
    expect(percentToBps("2.5")).toBe(250);
    expect(() => rupeesToMinor("12.345")).toThrow();
  });
});

describe("Test Case 1 — weekly 2% discount", () => {
  const q = quotePrice(R(2500), { cycleDiscountBps: DEFAULT_BILLING_POLICY.cycleDiscountBps.WEEKLY });
  it("discounts ₹50 to collect ₹2,450", () => {
    expect(q.cycleDiscountMinor).toBe(R(50));
    expect(q.finalMinor).toBe(R(2450));
  });
  it("splits ₹2,450 into ₹1,715 teacher / ₹735 platform", () => {
    const s = splitRevenue(q.netRevenueMinor, 7000);
    expect(s.teacherMinor).toBe(R(1715));
    expect(s.platformMinor).toBe(R(735));
  });
});

describe("Test Case 2 — monthly 5% discount", () => {
  const q = quotePrice(R(10000), { cycleDiscountBps: DEFAULT_BILLING_POLICY.cycleDiscountBps.MONTHLY });
  it("discounts ₹500 to collect ₹9,500", () => {
    expect(q.discountMinor).toBe(R(500));
    expect(q.finalMinor).toBe(R(9500));
  });
  it("splits into ₹6,650 / ₹2,850", () => {
    const s = splitRevenue(q.finalMinor, 7000);
    expect(s).toMatchObject({ teacherMinor: R(6650), platformMinor: R(2850) });
  });
});

describe("Test Case 3 — 20-class package for ₹10,000", () => {
  it("allocates ₹500 per class", () => {
    expect(allocatedRevenueForClass(R(10000), 20, 0)).toBe(R(500));
    expect(allocatedRevenueForClass(R(10000), 20, 19)).toBe(R(500));
  });
  it("after 8 classes: ₹4,000 recognised, ₹2,800 teacher, ₹1,200 platform, 12 left unearned", () => {
    const recognised = recognisedRevenue(R(10000), 20, 8);
    expect(recognised).toBe(R(4000));
    const s = splitRevenue(recognised, 7000);
    expect(s.teacherMinor).toBe(R(2800));
    expect(s.platformMinor).toBe(R(1200));
    expect(R(10000) - recognised).toBe(R(6000)); // still prepaid, not teacher income
  });
  it("nothing is earned at purchase", () => {
    expect(recognisedRevenue(R(10000), 20, 0)).toBe(0);
  });
});

describe("package allocation rounding", () => {
  it("largest remainder sums exactly to the paid amount", () => {
    for (const [total, n] of [[100000, 3], [99999, 7], [1, 3], [R(2450), 6], [12345, 10]] as const) {
      expect(recognisedRevenue(total, n, n)).toBe(total);
      const slices = Array.from({ length: n }, (_, i) => allocatedRevenueForClass(total, n, i));
      expect(Math.max(...slices) - Math.min(...slices)).toBeLessThanOrEqual(1);
    }
  });
  it("extra (admin-granted) credits beyond the purchased count recognise nothing", () => {
    expect(allocatedRevenueForClass(R(10000), 20, 20)).toBe(0);
    expect(allocatedRevenueForClass(0, 5, 0)).toBe(0);
  });
  it("per-class teacher shares sum to within n paise of the package-level split and never exceed revenue", () => {
    const total = 99999;
    const n = 7;
    let teacher = 0;
    let platform = 0;
    for (let i = 0; i < n; i += 1) {
      const s = splitRevenue(allocatedRevenueForClass(total, n, i), 7000);
      teacher += s.teacherMinor;
      platform += s.platformMinor;
    }
    expect(teacher + platform).toBe(total);
    expect(Math.abs(teacher - splitRevenue(total, 7000).teacherMinor)).toBeLessThanOrEqual(n);
  });
});

describe("70:30 split", () => {
  it("always sums to the revenue, including reversals", () => {
    for (const rev of [1, 7, 999, 123457, -50000, 0]) {
      const s = splitRevenue(rev, 7000);
      expect(s.teacherMinor + s.platformMinor).toBe(rev);
    }
  });
  it("honours per-teacher configured shares", () => {
    expect(splitRevenue(R(1000), 7500).teacherMinor).toBe(R(750));
    expect(splitRevenue(R(1000), 6000).platformMinor).toBe(R(400));
  });
});

describe("discount engine", () => {
  it("single class has no default discount", () => {
    expect(quotePrice(R(700), { cycleDiscountBps: 0 }).finalMinor).toBe(R(700));
  });
  it("non-stackable promo: the larger discount wins", () => {
    const better = quotePrice(R(10000), { cycleDiscountBps: 500, promo: { percentBps: 1000, stackable: false } });
    expect(better).toMatchObject({ cycleDiscountMinor: 0, promoDiscountMinor: R(1000), finalMinor: R(9000), promoApplied: true });
    const worse = quotePrice(R(10000), { cycleDiscountBps: 500, promo: { percentBps: 200, stackable: false } });
    expect(worse).toMatchObject({ cycleDiscountMinor: R(500), promoDiscountMinor: 0, promoApplied: false, promoRejectedReason: "CYCLE_DISCOUNT_BETTER" });
  });
  it("stackable promo applies on the discounted price and respects the cap", () => {
    const q = quotePrice(R(10000), { cycleDiscountBps: 500, promo: { percentBps: 1000, maxDiscountMinor: R(600), stackable: true } });
    expect(q.cycleDiscountMinor).toBe(R(500));
    expect(q.promoDiscountMinor).toBe(R(600)); // 10% of 9,500 = 950, capped at 600
    expect(q.finalMinor).toBe(R(8900));
  });
  it("enforces minimum order value", () => {
    const q = quotePrice(R(500), { cycleDiscountBps: 0, promo: { flatMinor: R(100), minOrderMinor: R(1000), stackable: true } });
    expect(q.promoApplied).toBe(false);
    expect(q.promoRejectedReason).toBe("MIN_ORDER");
    expect(q.finalMinor).toBe(R(500));
  });
  it("never produces a negative price", () => {
    const q = quotePrice(R(100), { cycleDiscountBps: 500, promo: { flatMinor: R(500), stackable: true } });
    expect(q.finalMinor).toBe(0);
    expect(q.cycleDiscountMinor + q.promoDiscountMinor).toBe(R(100));
  });
  it("extracts inclusive tax from the price and keeps it out of revenue", () => {
    const q = quotePrice(R(1180), { cycleDiscountBps: 0, taxRateBps: 1800, pricesIncludeTax: true });
    expect(q.finalMinor).toBe(R(1180));
    expect(q.taxMinor).toBe(R(180));
    expect(q.netRevenueMinor).toBe(R(1000));
  });
  it("adds exclusive tax on top", () => {
    const q = quotePrice(R(1000), { cycleDiscountBps: 0, taxRateBps: 1800, pricesIncludeTax: false });
    expect(q.finalMinor).toBe(R(1180));
    expect(q.netRevenueMinor).toBe(R(1000));
  });
});

describe("profitability preview", () => {
  it("flags a discount that drops below the 15% target and never touches the teacher share", () => {
    const quote = quotePrice(R(10000), { cycleDiscountBps: 500 });
    const est = estimateProfitability({ quote, teacherShareBps: 7000, gatewayFeeBps: 200, otherDirectCostBps: 1200, targetMarginBps: 1500 });
    expect(est.teacherPayoutMinor).toBe(R(6650));
    expect(est.platformCommissionMinor).toBe(R(2850));
    expect(est.gatewayFeeMinor).toBe(R(190));
    expect(est.platformContributionMinor).toBe(R(2850 - 190 - 1140));
    expect(est.meetsTarget).toBe(true); // 16%
    const est2 = estimateProfitability({ quote, teacherShareBps: 7000, gatewayFeeBps: 200, otherDirectCostBps: 1400, targetMarginBps: 1500 });
    expect(est2.meetsTarget).toBe(false);
  });
});

describe("policy", () => {
  it("defaults to 0/2/5% and fills gaps in stored settings", () => {
    const p = normalizeBillingPolicy({ cycleDiscountBps: { WEEKLY: 300 }, noShowPolicy: "bogus" });
    expect(p.cycleDiscountBps).toEqual({ SINGLE_CLASS: 0, WEEKLY: 300, MONTHLY: 500, PREPAID: 0 });
    expect(p.noShowPolicy).toBe("DEDUCT");
    expect(p.reminders.lowCreditThresholds).toEqual([5, 2, 1, 0]);
  });
  it("a plan's own discount overrides the cycle default", () => {
    expect(effectiveCycleDiscountBps({ billingCycle: "MONTHLY", discountBps: null }, DEFAULT_BILLING_POLICY)).toBe(500);
    expect(effectiveCycleDiscountBps({ billingCycle: "MONTHLY", discountBps: 0 }, DEFAULT_BILLING_POLICY)).toBe(0);
  });
});
