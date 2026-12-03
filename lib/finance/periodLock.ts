import "server-only";
import { prisma } from "@/lib/db/prisma";
import { FinancePeriodLockedError } from "@/lib/finance/errors";

/**
 * Refuses a finance write dated inside a CLOSED month. Called by every
 * expense / payroll / payout / campaign-metric mutation with the month(s) the
 * write touches (both the old and the new date when a date moves).
 */
export async function assertPeriodsOpen(...months: (string | null | undefined)[]): Promise<void> {
  const keys = [...new Set(months.filter((m): m is string => Boolean(m)))];
  if (!keys.length) return;
  const closed = await prisma.financialPeriod.findFirst({
    where: { periodMonth: { in: keys }, status: "CLOSED" },
    select: { periodMonth: true },
  });
  if (closed) throw new FinancePeriodLockedError(closed.periodMonth);
}

export async function closedMonths(): Promise<Set<string>> {
  const rows = await prisma.financialPeriod.findMany({ where: { status: "CLOSED" }, select: { periodMonth: true } });
  return new Set(rows.map((r) => r.periodMonth));
}
