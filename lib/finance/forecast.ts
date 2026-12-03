/**
 * A deliberately simple, transparent one-month forecast. Pure. Every output
 * is a product of the inputs shown next to it — no hidden modelling — and the
 * result is always labelled FORECAST and never stored with actuals.
 *
 * new students        = expected leads × conversion   (or the direct figure)
 * renewals            = active students × renewal rate
 * collections         = (new + renewals) × average package value
 * recognised revenue  = expected completed classes × average revenue per class
 * teacher share       = recognised × teacher bps
 * platform revenue    = recognised − teacher share
 * gateway charges     = collections × historical gateway bps
 * expenses            = marketing budget + salaries + other fixed + gateway
 * operating profit    = platform revenue − expenses
 */
import { z } from "zod";
import { applyBps, percentOf, splitShare } from "@/lib/finance/money";

export const forecastInputSchema = z.object({
  expectedLeads: z.number().int().min(0).max(1_000_000),
  conversionBps: z.number().int().min(0).max(10_000),
  /** Overrides leads × conversion when set. */
  expectedNewStudents: z.number().int().min(0).max(1_000_000).nullable(),
  activeStudents: z.number().int().min(0).max(1_000_000),
  renewalBps: z.number().int().min(0).max(10_000),
  avgPackageValueMinor: z.number().int().min(0),
  expectedCompletedClasses: z.number().int().min(0).max(10_000_000),
  avgRevenuePerClassMinor: z.number().int().min(0),
  teacherShareBps: z.number().int().min(0).max(10_000),
  marketingBudgetMinor: z.number().int().min(0),
  salariesMinor: z.number().int().min(0),
  otherFixedMinor: z.number().int().min(0),
  gatewayBps: z.number().int().min(0).max(1_000),
  targetBps: z.number().int().min(0).max(10_000),
});

export type ForecastInput = z.infer<typeof forecastInputSchema>;

export type ForecastResult = {
  newStudents: number;
  renewals: number;
  collectionsMinor: number;
  recognisedRevenueMinor: number;
  teacherShareMinor: number;
  platformRevenueMinor: number;
  gatewayMinor: number;
  expensesMinor: number;
  operatingProfitMinor: number;
  collectionMarginPct: number | null;
  platformMarginPct: number | null;
  targetAmountMinor: number;
  meetsTarget: boolean | null;
};

export function runForecast(input: ForecastInput): ForecastResult {
  const newStudents = input.expectedNewStudents ?? Math.round((input.expectedLeads * input.conversionBps) / 10_000);
  const renewals = Math.round((input.activeStudents * input.renewalBps) / 10_000);
  const collectionsMinor = (newStudents + renewals) * input.avgPackageValueMinor;
  const recognisedRevenueMinor = input.expectedCompletedClasses * input.avgRevenuePerClassMinor;
  const { teacherMinor, platformMinor } = splitShare(recognisedRevenueMinor, input.teacherShareBps);
  const gatewayMinor = applyBps(collectionsMinor, input.gatewayBps);
  const expensesMinor = input.marketingBudgetMinor + input.salariesMinor + input.otherFixedMinor + gatewayMinor;
  const operatingProfitMinor = platformMinor - expensesMinor;
  const targetAmountMinor = applyBps(collectionsMinor, input.targetBps);
  return {
    newStudents,
    renewals,
    collectionsMinor,
    recognisedRevenueMinor,
    teacherShareMinor: teacherMinor,
    platformRevenueMinor: platformMinor,
    gatewayMinor,
    expensesMinor,
    operatingProfitMinor,
    collectionMarginPct: percentOf(operatingProfitMinor, collectionsMinor),
    platformMarginPct: percentOf(operatingProfitMinor, platformMinor),
    targetAmountMinor,
    meetsTarget: collectionsMinor > 0 ? operatingProfitMinor >= targetAmountMinor : null,
  };
}
