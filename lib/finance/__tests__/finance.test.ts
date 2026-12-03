import { describe, expect, it } from "vitest";
import { allocateEvenly, applyBps, formatINRCompact, parseRupeesToPaise, percentOf, splitShare } from "@/lib/finance/money";
import { compare } from "@/lib/finance/growth";
import { computePnl, emptyExpenses, evaluateTarget, budgetUtilisation, type PnlInput } from "@/lib/finance/profit";
import { attributeCampaign, marketingKpis } from "@/lib/finance/marketing";
import { payable, prorateSalary, salaryStatus } from "@/lib/finance/payroll";
import { runForecast } from "@/lib/finance/forecast";
import { evaluateAlerts, type AlertInput } from "@/lib/finance/alerts";
import { monthKeysInRange, previousRange, resolveRange } from "@/lib/finance/periods";
import { DEFAULT_FINANCE_POLICY, targetBpsFor } from "@/lib/finance/policy";

const R = (rupees: number) => rupees * 100;

describe("revenue sharing", () => {
  it("₹10,000 → ₹7,000 teacher / ₹3,000 platform", () => {
    expect(splitShare(R(10_000), 7000)).toEqual({ teacherMinor: R(7_000), platformMinor: R(3_000) });
  });

  it("splits the discounted amount, not the list price", () => {
    // ₹10,000 list, 5% monthly discount → ₹9,500 eligible.
    const eligible = R(10_000) - applyBps(R(10_000), 500);
    expect(eligible).toBe(R(9_500));
    expect(splitShare(eligible, 7000)).toEqual({ teacherMinor: R(6_650), platformMinor: R(2_850) });
  });

  it("partial refund reduces eligible revenue and both shares", () => {
    const eligible = R(10_000) - R(2_000);
    const { teacherMinor, platformMinor } = splitShare(eligible, 7000);
    expect(teacherMinor + platformMinor).toBe(R(8_000));
    expect(teacherMinor).toBe(R(5_600));
  });

  it("shares always sum exactly, even on odd paise", () => {
    for (const amount of [1, 3, 7, 99, 101, 333_333, 1_000_001]) {
      const { teacherMinor, platformMinor } = splitShare(amount, 7000);
      expect(teacherMinor + platformMinor).toBe(amount);
    }
  });

  it("allocates a prepaid package across classes with no lost paisa", () => {
    const slices = allocateEvenly(R(10_000) + 1, 3);
    expect(slices.reduce((a, b) => a + b, 0)).toBe(R(10_000) + 1);
    expect(Math.max(...slices) - Math.min(...slices)).toBeLessThanOrEqual(1);
  });

  it("applyBps rounds half away from zero and survives large amounts", () => {
    expect(applyBps(5, 1000)).toBe(1); // 0.5 → 1
    expect(applyBps(-5, 1000)).toBe(-1);
    expect(applyBps(900_000_000_000_000, 7000)).toBe(630_000_000_000_000);
  });
});

describe("money parsing", () => {
  it("parses rupee strings without floats", () => {
    expect(parseRupeesToPaise("1,234.5")).toBe(123_450);
    expect(parseRupeesToPaise("₹0.10")).toBe(10);
    expect(parseRupeesToPaise("12.345")).toBeNull();
    expect(parseRupeesToPaise("abc")).toBeNull();
  });
  it("formats Indian compact notation", () => {
    expect(formatINRCompact(R(350_000))).toBe("₹3.5L");
    expect(formatINRCompact(R(12_500_000))).toBe("₹1.25Cr");
  });
});

function pnl(overrides: Partial<PnlInput> = {}) {
  const expenses = emptyExpenses();
  expenses.MARKETING = R(4_000);
  expenses.SALARIES = R(5_000);
  expenses.GATEWAY = R(500);
  expenses.HOSTING_SOFTWARE = R(1_000);
  expenses.OTHER = R(500);
  return computePnl({
    grossFeesMinor: R(100_000),
    discountsMinor: 0,
    refundsMinor: 0,
    netCollectionsMinor: R(100_000),
    taxCollectedMinor: 0,
    recognisedRevenueMinor: R(100_000),
    teacherShareMinor: R(70_000),
    platformShareMinor: R(30_000),
    otherPlatformRevenueMinor: 0,
    expenses,
    targetBps: 1500,
    ...overrides,
  });
}

describe("profitability", () => {
  it("matches the brief's worked example: ₹30,000 − ₹11,000 = ₹19,000", () => {
    const result = pnl();
    expect(result.platformRevenueMinor).toBe(R(30_000));
    expect(result.totalExpensesMinor).toBe(R(11_000));
    expect(result.operatingProfitMinor).toBe(R(19_000));
    expect(result.collectionMarginPct).toBe(19);
    expect(result.platformMarginPct).toBeCloseTo(63.33, 2);
    expect(result.target.achieved).toBe(true);
  });

  it("does not subtract the teacher's 70% a second time", () => {
    const result = pnl();
    expect(result.operatingProfitMinor).not.toBe(R(30_000) - R(70_000) - R(11_000));
  });

  it("zero-revenue month: margins are null, target not measurable", () => {
    const result = pnl({
      grossFeesMinor: 0,
      netCollectionsMinor: 0,
      recognisedRevenueMinor: 0,
      teacherShareMinor: 0,
      platformShareMinor: 0,
    });
    expect(result.collectionMarginPct).toBeNull();
    expect(result.platformMarginPct).toBeNull();
    expect(result.target.achieved).toBeNull();
    expect(result.operatingProfitMinor).toBe(-R(11_000));
  });

  it("expenses exceeding platform revenue → negative profit", () => {
    const expenses = emptyExpenses();
    expenses.SALARIES = R(40_000);
    const result = pnl({ expenses });
    expect(result.operatingProfitMinor).toBe(-R(10_000));
    expect(result.target.achieved).toBe(false);
  });

  it("profit exactly at target counts as achieved", () => {
    const t = evaluateTarget(R(100_000), R(15_000), 1500);
    expect(t.achieved).toBe(true);
    expect(t.gapMinor).toBe(0);
    expect(t.gapPts).toBe(0);
  });

  it("brief example: 12% vs 15% → 3 points / ₹3,000 below", () => {
    const t = evaluateTarget(R(100_000), R(12_000), 1500);
    expect(t.actualPct).toBe(12);
    expect(t.gapPts).toBe(-3);
    expect(t.gapMinor).toBe(-R(3_000));
    expect(t.achieved).toBe(false);
  });

  it("above target", () => {
    expect(evaluateTarget(R(100_000), R(20_000), 1500).achieved).toBe(true);
  });

  it("tax is excluded from the eligible-collection base", () => {
    const result = pnl({ netCollectionsMinor: R(118_000), taxCollectedMinor: R(18_000) });
    expect(result.eligibleCollectionsMinor).toBe(R(100_000));
  });

  it("budget utilisation", () => {
    expect(budgetUtilisation(R(10_000), R(12_500))).toMatchObject({ remainingMinor: -R(2_500), utilisationPct: 125, overBudgetMinor: R(2_500) });
  });
});

describe("month-on-month", () => {
  it("previous zero → New, never ∞%", () => {
    expect(compare(500, 0)).toMatchObject({ pct: null, label: "New", direction: "up" });
  });
  it("both zero → flat 0%", () => {
    expect(compare(0, 0)).toMatchObject({ pct: 0, direction: "flat", label: null });
  });
  it("current zero → −100%", () => {
    expect(compare(0, 400)).toMatchObject({ pct: -100, direction: "down", tone: "bad" });
  });
  it("higher / lower", () => {
    expect(compare(150, 100).pct).toBe(50);
    expect(compare(50, 100).pct).toBe(-50);
  });
  it("loss shrinking reads as improvement", () => {
    expect(compare(-5_000, -10_000)).toMatchObject({ pct: 50, direction: "up", tone: "good" });
  });
  it("profit → loss", () => {
    expect(compare(-2_000, 1_000)).toMatchObject({ pct: -300, tone: "bad" });
  });
  it("negative from zero → N/A", () => {
    expect(compare(-1, 0).label).toBe("N/A");
  });
  it("expenses are neutral, not 'growth'", () => {
    expect(compare(200, 100, "neutral").tone).toBe("neutral");
  });
});

describe("marketing", () => {
  it("zero leads and zero spend give null KPIs, not Infinity", () => {
    const k = marketingKpis({ spendMinor: 0, leads: 0, newPayingCustomers: 0, attributedRevenueMinor: 0, platformShareBps: 3000 });
    expect(k).toMatchObject({ cplMinor: null, cacMinor: null, roas: null, roiPct: null });
  });

  it("documented formulas", () => {
    const k = marketingKpis({ spendMinor: R(10_000), leads: 50, newPayingCustomers: 4, attributedRevenueMinor: R(60_000), platformShareBps: 3000 });
    expect(k.cplMinor).toBe(R(200));
    expect(k.cacMinor).toBe(R(2_500));
    expect(k.roas).toBe(6);
    // gross profit = 30% × 60,000 = 18,000 → ROI = (18,000 − 10,000)/10,000 = 80%
    expect(k.roiPct).toBe(80);
  });

  const day = (d: string) => new Date(`${d}T10:00:00Z`);

  it("a student is counted once even with several leads and payments", () => {
    const payments = new Map([
      [
        "s1",
        [
          { studentId: "s1", paidAt: day("2026-11-05"), netMinor: R(5_000) },
          { studentId: "s1", paidAt: day("2026-11-20"), netMinor: R(5_000) },
        ],
      ],
    ]);
    const leads = [
      { leadCreatedAt: day("2026-11-01"), studentId: "s1" },
      { leadCreatedAt: day("2026-11-02"), studentId: "s1" },
    ];
    const r = attributeCampaign(leads, payments, 90, day("2026-11-01"), day("2026-12-01"));
    expect(r.newPayingCustomers).toBe(1);
    expect(r.attributedRevenueMinor).toBe(R(10_000));
  });

  it("refunds reduce attributed revenue; outside-window payments don't count", () => {
    const payments = new Map([
      [
        "s1",
        [
          { studentId: "s1", paidAt: day("2026-11-05"), netMinor: R(5_000) - R(2_000) },
          { studentId: "s1", paidAt: day("2027-06-01"), netMinor: R(9_000) },
        ],
      ],
    ]);
    const r = attributeCampaign([{ leadCreatedAt: day("2026-11-01"), studentId: "s1" }], payments, 30, day("2026-11-01"), day("2026-12-01"));
    expect(r.attributedRevenueMinor).toBe(R(3_000));
  });

  it("unconverted leads are never customers", () => {
    const r = attributeCampaign([{ leadCreatedAt: day("2026-11-01"), studentId: null }], new Map(), 30, day("2026-11-01"), day("2026-12-01"));
    expect(r.newPayingCustomers).toBe(0);
  });
});

describe("payroll", () => {
  it("joins mid-month → prorated by calendar days", () => {
    const r = prorateSalary(R(30_000), "2026-11", "2026-11-16", null);
    expect(r).toMatchObject({ workedDays: 15, daysInMonth: 30, baseMinor: R(15_000), prorated: true });
  });
  it("exits mid-month", () => {
    expect(prorateSalary(R(31_000), "2026-12", "2025-01-01", "2026-12-10").baseMinor).toBe(R(10_000));
  });
  it("not employed that month → 0", () => {
    expect(prorateSalary(R(30_000), "2026-10", "2026-11-16", null).baseMinor).toBe(0);
  });
  it("full month and NONE policy pay the full base", () => {
    expect(prorateSalary(R(30_000), "2026-11", "2026-01-01", null).baseMinor).toBe(R(30_000));
    expect(prorateSalary(R(30_000), "2026-11", "2026-11-16", null, "NONE").baseMinor).toBe(R(30_000));
  });
  it("incentive included, deductions can't push below zero", () => {
    expect(payable(R(20_000), R(3_000), R(1_000))).toBe(R(22_000));
    expect(() => payable(R(1_000), 0, R(2_000))).toThrow();
  });
  it("pending / partial / paid", () => {
    expect(salaryStatus(R(20_000), 0)).toBe("DUE");
    expect(salaryStatus(R(20_000), R(5_000))).toBe("PARTIALLY_PAID");
    expect(salaryStatus(R(20_000), R(20_000))).toBe("PAID");
  });
});

describe("periods (Asia/Kolkata)", () => {
  const now = new Date("2026-12-03T20:00:00Z"); // 4 Dec 01:30 IST
  it("'today' follows the IST date, not UTC", () => {
    expect(resolveRange("today", {}, now).fromKey).toBe("2026-12-04");
  });
  it("this month starts at IST midnight", () => {
    const r = resolveRange("this_month", {}, now);
    expect(r.from.toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(r.toKey).toBe("2026-12-31");
  });
  it("financial year is April–March", () => {
    expect(resolveRange("this_fy", {}, now)).toMatchObject({ fromKey: "2026-04-01", toKey: "2027-03-31" });
    expect(resolveRange("prev_fy", {}, now).fromKey).toBe("2025-04-01");
  });
  it("previous period of a month is the previous calendar month", () => {
    expect(previousRange(resolveRange("this_month", {}, now))).toMatchObject({ fromKey: "2026-11-01", toKey: "2026-11-30" });
  });
  it("previous period of last 7 days is the 7 days before", () => {
    const r = resolveRange("last_7", {}, now);
    expect(previousRange(r)).toMatchObject({ days: 7, toKey: "2026-11-27" });
  });
  it("rejects inverted custom ranges", () => {
    expect(() => resolveRange("custom", { from: "2026-12-10", to: "2026-12-01" }, now)).toThrow();
  });
  it("lists the months a quarter touches", () => {
    expect(monthKeysInRange(resolveRange("this_quarter", {}, now))).toEqual(["2026-10", "2026-11", "2026-12"]);
  });
});

describe("profit target setting", () => {
  it("defaults to 15% and is effective-dated", () => {
    expect(targetBpsFor("2026-12", DEFAULT_FINANCE_POLICY.profitTargets)).toBe(1500);
    const targets = [
      { bps: 1500, effectiveFrom: "2026-01" },
      { bps: 2000, effectiveFrom: "2027-01" },
    ];
    expect(targetBpsFor("2026-12", targets)).toBe(1500);
    expect(targetBpsFor("2027-02", targets)).toBe(2000);
  });
});

describe("forecast", () => {
  it("is a transparent product of its inputs", () => {
    const f = runForecast({
      expectedLeads: 100,
      conversionBps: 1000,
      expectedNewStudents: null,
      activeStudents: 20,
      renewalBps: 5000,
      avgPackageValueMinor: R(10_000),
      expectedCompletedClasses: 200,
      avgRevenuePerClassMinor: R(500),
      teacherShareBps: 7000,
      marketingBudgetMinor: R(10_000),
      salariesMinor: R(10_000),
      otherFixedMinor: R(2_000),
      gatewayBps: 200,
      targetBps: 1500,
    });
    expect(f.newStudents).toBe(10);
    expect(f.renewals).toBe(10);
    expect(f.collectionsMinor).toBe(R(200_000));
    expect(f.platformRevenueMinor).toBe(R(30_000));
    expect(f.gatewayMinor).toBe(R(4_000));
    expect(f.operatingProfitMinor).toBe(R(30_000) - R(26_000));
    expect(f.meetsTarget).toBe(false);
  });
});

describe("alerts", () => {
  const base: AlertInput = {
    monthLabel: "Dec 2026",
    operatingProfitMinor: R(19_000),
    collectionMarginPct: 19,
    targetPct: 15,
    eligibleCollectionsMinor: R(100_000),
    marketingBudgetMinor: R(5_000),
    marketingActualMinor: R(4_000),
    salaryCommitmentMinor: R(5_000),
    salaryLimitMinor: null,
    expensesGrowthPct: 5,
    platformRevenueGrowthPct: 10,
    unsettledEarningsMinor: 0,
    staleUnsettledEarningsMinor: 0,
    openReconciliationIssues: 0,
    criticalReconciliationIssues: 0,
  };
  it("a healthy month raises nothing", () => {
    expect(evaluateAlerts(base)).toEqual([]);
  });
  it("flags below-target, negative profit, over-budget and outpacing expenses", () => {
    const keys = evaluateAlerts({
      ...base,
      operatingProfitMinor: -R(1_000),
      collectionMarginPct: -1,
      marketingActualMinor: R(6_000),
      expensesGrowthPct: 30,
      staleUnsettledEarningsMinor: R(100),
      openReconciliationIssues: 2,
    }).map((a) => a.key);
    expect(keys).toEqual(
      expect.arrayContaining(["negative-profit", "below-target", "marketing-over-budget", "expenses-outpacing", "unreconciled-payouts", "ledger-discrepancies"]),
    );
  });
});

describe("percentOf", () => {
  it("null on zero denominators", () => {
    expect(percentOf(5, 0)).toBeNull();
    expect(percentOf(1, 3)).toBe(33.33);
  });
});
