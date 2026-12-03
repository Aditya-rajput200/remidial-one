/**
 * Payroll arithmetic. Pure.
 *
 * Proration policy (FinancePolicy.payrollProration):
 * - CALENDAR_DAYS: base × days employed in the month / days in the month,
 *   rounded half-up to the paisa. A join on the 16th of a 30-day month earns
 *   15/30. Exit date is the last working day (inclusive).
 * - NONE: the full base for any month the employee was on the books.
 * Incentives and deductions are entered per month, never derived.
 */
import { daysInMonth, parseMonthKey } from "@/lib/finance/periods";

export type ProrationResult = { baseMinor: number; workedDays: number; daysInMonth: number; prorated: boolean };

/** `joining`/`exit` are "YYYY-MM-DD" calendar dates. */
export function prorateSalary(
  monthlyBaseMinor: number,
  monthKey: string,
  joining: string,
  exit: string | null,
  policy: "CALENDAR_DAYS" | "NONE" = "CALENDAR_DAYS",
): ProrationResult {
  const { y, m } = parseMonthKey(monthKey);
  const total = daysInMonth(y, m);
  const first = `${monthKey}-01`;
  const last = `${monthKey}-${String(total).padStart(2, "0")}`;
  const start = joining > first ? joining : first;
  const end = exit && exit < last ? exit : last;
  if (start > end) return { baseMinor: 0, workedDays: 0, daysInMonth: total, prorated: true };
  const worked = Number(end.slice(8, 10)) - Number(start.slice(8, 10)) + 1;
  if (policy === "NONE" || worked === total) {
    return { baseMinor: monthlyBaseMinor, workedDays: worked, daysInMonth: total, prorated: false };
  }
  const baseMinor = Math.floor((monthlyBaseMinor * worked * 2 + total) / (2 * total));
  return { baseMinor, workedDays: worked, daysInMonth: total, prorated: true };
}

export function payable(baseMinor: number, incentiveMinor: number, deductionMinor: number): number {
  const value = baseMinor + incentiveMinor - deductionMinor;
  if (value < 0) throw new RangeError("Deductions can't exceed base pay plus incentives.");
  return value;
}

export function salaryStatus(payableMinor: number, paidMinor: number): "DUE" | "PARTIALLY_PAID" | "PAID" {
  if (paidMinor <= 0) return payableMinor === 0 ? "PAID" : "DUE";
  return paidMinor >= payableMinor ? "PAID" : "PARTIALLY_PAID";
}

export function expensePaymentStatus(totalMinor: number, paidMinor: number): "UNPAID" | "PARTIALLY_PAID" | "PAID" {
  if (paidMinor <= 0) return "UNPAID";
  return paidMinor >= totalMinor ? "PAID" : "PARTIALLY_PAID";
}

export function employeeCode(n: number): string {
  return `EMP-${String(n).padStart(4, "0")}`;
}
