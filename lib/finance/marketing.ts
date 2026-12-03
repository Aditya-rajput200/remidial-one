/**
 * Marketing KPIs. Pure; every denominator of 0 yields null ("—"), never ∞.
 *
 * CPL  = spend / leads
 * CAC  = acquisition spend / new paying customers
 * ROAS = attributed revenue / spend                (×)
 * ROI  = (attributed gross profit − spend) / spend × 100
 *        gross profit = the platform's share of attributed net collections
 *        (the teacher's share was never ours to earn back the spend with).
 */
import { applyBps, divideMinor, percentOf, ratio } from "@/lib/finance/money";

export type MarketingInput = {
  spendMinor: number;
  leads: number;
  qualifiedLeads?: number;
  newPayingCustomers: number;
  attributedRevenueMinor: number;
  /** Platform share bps applied to attributed revenue (10000 − teacher bps). */
  platformShareBps: number;
};

export type MarketingKpis = {
  cplMinor: number | null;
  cacMinor: number | null;
  roas: number | null;
  roiPct: number | null;
  attributedGrossProfitMinor: number;
  leadToCustomerPct: number | null;
};

export function marketingKpis(input: MarketingInput): MarketingKpis {
  const attributedGrossProfitMinor = applyBps(input.attributedRevenueMinor, input.platformShareBps);
  return {
    cplMinor: divideMinor(input.spendMinor, input.leads),
    cacMinor: divideMinor(input.spendMinor, input.newPayingCustomers),
    roas: ratio(input.attributedRevenueMinor, input.spendMinor),
    roiPct: percentOf(attributedGrossProfitMinor - input.spendMinor, input.spendMinor),
    attributedGrossProfitMinor,
    leadToCustomerPct: percentOf(input.newPayingCustomers, input.leads),
  };
}

export type AttributionPayment = { studentId: string; paidAt: Date; netMinor: number };

/**
 * New paying customers and attributed revenue for one campaign's leads.
 * - A student counts once per campaign, on their first captured payment
 *   inside the attribution window (lead created → +windowDays).
 * - Revenue is net of refunds and only from payments inside the window.
 * - `countFrom`/`countTo` restrict which first payments are "acquired in the
 *   selected period" — revenue follows the same customers.
 */
export function attributeCampaign(
  leads: { leadCreatedAt: Date; studentId: string | null }[],
  paymentsByStudent: Map<string, AttributionPayment[]>,
  windowDays: number,
  countFrom: Date,
  countTo: Date,
): { newPayingCustomers: number; attributedRevenueMinor: number; customerIds: string[] } {
  const seen = new Set<string>();
  let revenue = 0;
  for (const lead of leads) {
    if (!lead.studentId || seen.has(lead.studentId)) continue;
    const windowEnd = lead.leadCreatedAt.getTime() + windowDays * 86_400_000;
    const inWindow = (paymentsByStudent.get(lead.studentId) ?? [])
      .filter((p) => p.paidAt.getTime() >= lead.leadCreatedAt.getTime() && p.paidAt.getTime() <= windowEnd)
      .sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());
    if (!inWindow.length) continue;
    const first = inWindow[0].paidAt.getTime();
    if (first < countFrom.getTime() || first >= countTo.getTime()) continue;
    seen.add(lead.studentId);
    revenue += inWindow.reduce((sum, p) => sum + p.netMinor, 0);
  }
  return { newPayingCustomers: seen.size, attributedRevenueMinor: revenue, customerIds: [...seen] };
}
