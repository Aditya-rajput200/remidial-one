/**
 * Informational alerts. Pure. Alerts never act — they never change a price,
 * a payout or a record (the brief's rule) — they only point at what to look at.
 */
import { formatINR, formatPct } from "@/lib/finance/money";

export type FinanceAlert = {
  key: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  href?: string;
};

export type AlertInput = {
  monthLabel: string;
  operatingProfitMinor: number;
  collectionMarginPct: number | null;
  targetPct: number;
  eligibleCollectionsMinor: number;
  marketingBudgetMinor: number | null;
  marketingActualMinor: number;
  salaryCommitmentMinor: number;
  salaryLimitMinor: number | null;
  expensesGrowthPct: number | null;
  platformRevenueGrowthPct: number | null;
  unsettledEarningsMinor: number;
  staleUnsettledEarningsMinor: number;
  openReconciliationIssues: number;
  criticalReconciliationIssues: number;
  setupMissing?: string[];
};

export function evaluateAlerts(i: AlertInput): FinanceAlert[] {
  const alerts: FinanceAlert[] = [];
  for (const what of i.setupMissing ?? []) {
    alerts.push({ key: `setup:${what}`, severity: "warning", title: "Data source not available", detail: what });
  }
  if (i.operatingProfitMinor < 0) {
    alerts.push({
      key: "negative-profit",
      severity: "critical",
      title: `Operating loss in ${i.monthLabel}`,
      detail: `Operating profit is ${formatINR(i.operatingProfitMinor)}. Platform revenue does not cover operating expenses.`,
      href: "/admin/finance/profitability",
    });
  }
  if (i.eligibleCollectionsMinor > 0 && i.collectionMarginPct !== null && i.collectionMarginPct < i.targetPct) {
    alerts.push({
      key: "below-target",
      severity: i.collectionMarginPct < 0 ? "critical" : "warning",
      title: `Margin below the ${formatPct(i.targetPct)} target`,
      detail: `${i.monthLabel}: ${formatPct(i.collectionMarginPct)} of eligible collections.`,
      href: "/admin/finance/profitability",
    });
  }
  if (i.marketingBudgetMinor !== null && i.marketingActualMinor > i.marketingBudgetMinor) {
    alerts.push({
      key: "marketing-over-budget",
      severity: "warning",
      title: "Marketing spend is over budget",
      detail: `${formatINR(i.marketingActualMinor)} spent against a ${formatINR(i.marketingBudgetMinor)} budget.`,
      href: "/admin/finance/budgets",
    });
  }
  if (i.salaryLimitMinor !== null && i.salaryCommitmentMinor > i.salaryLimitMinor) {
    alerts.push({
      key: "salary-limit",
      severity: "warning",
      title: "Salary commitment above the configured limit",
      detail: `${formatINR(i.salaryCommitmentMinor)} a month against a ${formatINR(i.salaryLimitMinor)} limit.`,
      href: "/admin/finance/team",
    });
  }
  if (i.expensesGrowthPct !== null && i.platformRevenueGrowthPct !== null && i.expensesGrowthPct > i.platformRevenueGrowthPct && i.expensesGrowthPct > 0) {
    alerts.push({
      key: "expenses-outpacing",
      severity: "info",
      title: "Expenses are growing faster than platform revenue",
      detail: `Expenses ${formatPct(i.expensesGrowthPct)} vs platform revenue ${formatPct(i.platformRevenueGrowthPct)} on the previous period.`,
      href: "/admin/finance/expenses",
    });
  }
  if (i.staleUnsettledEarningsMinor > 0) {
    alerts.push({
      key: "unreconciled-payouts",
      severity: "warning",
      title: "Teacher earnings from closed months are not yet in a payout",
      detail: `${formatINR(i.staleUnsettledEarningsMinor)} earned before this month has no payout record.`,
      href: "/admin/finance/teachers",
    });
  }
  if (i.openReconciliationIssues > 0) {
    alerts.push({
      key: "ledger-discrepancies",
      severity: i.criticalReconciliationIssues > 0 ? "critical" : "warning",
      title: "Open payment / ledger discrepancies",
      detail: `${i.openReconciliationIssues} open reconciliation issue(s)${i.criticalReconciliationIssues ? `, ${i.criticalReconciliationIssues} critical` : ""}.`,
      href: "/admin/finance/closing",
    });
  }
  return alerts;
}
