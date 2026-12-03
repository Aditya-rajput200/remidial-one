import "server-only";
import { prisma } from "@/lib/db/prisma";
import { runJob, type JobResult } from "@/lib/billing/jobs";
import { notifyPermissionHolders } from "@/lib/notifications/create";
import { generateRecurringExpenses } from "@/lib/finance/expenses";
import { buildOverview } from "@/lib/finance/overview";
import { runReconciliation } from "@/lib/finance/reconciliation";
import { addDays, keyToDateColumn, monthLabel, monthRange, previousRange, shiftMonthKey, startOf, todayIst, ymdKey } from "@/lib/finance/periods";

/**
 * Scheduled finance jobs. Each runs through runJob (JobRun (job, windowKey) is
 * unique), so a cron retry or an overlapping "Run now" can't double-post a
 * recurring expense or double-send a reminder. Dates are Asia/Kolkata.
 *
 * Notifications deliberately carry NO amounts: they go to everyone holding the
 * permission and can be emailed, so they only say what needs attention and
 * link to the screen (which enforces its own permission).
 */
export async function runFinanceJobs(now: Date = new Date(), opts: { force?: boolean } = {}): Promise<JobResult[]> {
  const today = todayIst(now);
  const dayKey = ymdKey(today);
  const month = dayKey.slice(0, 7);
  const prevMonth = shiftMonthKey(month, -1);
  // Week window = the Monday of the IST week.
  const weekday = new Date(Date.UTC(today.y, today.m - 1, today.d)).getUTCDay(); // 0 Sun
  const monday = ymdKey(addDays(today, -((weekday + 6) % 7)));
  const results: JobResult[] = [];

  // 1. Recurring expenses for this month (idempotent per template + month).
  results.push(await runJob("finance.recurring-expenses", dayKey, () => generateRecurringExpenses(null, month), opts));

  // 2. Monthly summary + target check for last month, IST day 1–5.
  if (today.d <= 5 || opts.force) {
    results.push(
      await runJob(
        "finance.monthly-summary",
        prevMonth,
        async () => {
          const range = monthRange(prevMonth);
          const o = await buildOverview(range, previousRange(range));
          const t = o.target;
          const status = t.achieved === null ? "no collections recorded" : t.achieved ? "profit target met" : "below the profit target";
          await notifyPermissionHolders("finance.read", {
            type: "GENERAL",
            title: `${monthLabel(prevMonth)} business summary is ready (${status})`,
            body: "Open Business & Finance to review the month and start the month-end close.",
            linkUrl: `/admin/finance?range=custom&from=${range.fromKey}&to=${range.toKey}`,
            email: true,
          });
          const critical = o.alerts.filter((a) => a.severity === "critical");
          if (critical.length) {
            await notifyPermissionHolders("finance.manage", {
              type: "GENERAL",
              title: `${critical.length} finance alert(s) for ${monthLabel(prevMonth)}`,
              body: critical.map((a) => a.title).join(" · ").slice(0, 400),
              linkUrl: "/admin/finance/profitability",
            });
          }
          return { status, alerts: o.alerts.map((a) => a.key) };
        },
        opts,
      ),
    );
  }

  // 3. Payroll reminder from the 25th: monthly staff with no salary record yet.
  if (today.d >= 25 || opts.force) {
    results.push(
      await runJob(
        "finance.payroll-reminder",
        month,
        async () => {
          const r = monthRange(month);
          const missing = await prisma.employee.count({
            where: { status: { not: "EXITED" }, salaryType: "MONTHLY_FIXED", baseSalaryMinor: { gt: 0 }, joiningDate: { lt: r.to }, salaryRecords: { none: { payrollMonth: month } } },
          });
          if (missing) {
            await notifyPermissionHolders("payroll.manage", {
              type: "GENERAL",
              title: `Payroll for ${monthLabel(month)}: ${missing} employee(s) without a salary record`,
              body: "Generate this month's payroll from Business & Finance → Payroll.",
              linkUrl: `/admin/finance/team?month=${month}`,
              email: true,
            });
          }
          return { missing };
        },
        opts,
      ),
    );
  }

  // 4. Weekly: pending payouts, unpaid bills, reconciliation.
  results.push(
    await runJob(
      "finance.payout-reminder",
      monday,
      async () => {
        const [unsettled, open] = await Promise.all([
          prisma.teacherEarning.groupBy({ by: ["mentorId"], where: { payoutId: null, earnedAt: { lt: monthRange(month).from } } }),
          prisma.teacherPayout.count({ where: { status: { in: ["PENDING", "APPROVED", "PROCESSING", "FAILED"] } } }),
        ]);
        if (unsettled.length || open) {
          await notifyPermissionHolders("payouts.manage", {
            type: "GENERAL",
            title: `Teacher payouts need attention: ${open} open payout(s), ${unsettled.length} teacher(s) with unsettled earnings from past months`,
            linkUrl: "/admin/finance/teachers?tab=payouts",
          });
        }
        return { openPayouts: open, teachersUnsettled: unsettled.length };
      },
      opts,
    ),
  );

  results.push(
    await runJob(
      "finance.unpaid-bills",
      monday,
      async () => {
        const soon = keyToDateColumn(ymdKey(addDays(today, 7)));
        const due = await prisma.businessExpense.count({
          where: { status: "POSTED", isPlanned: false, paymentStatus: { not: "PAID" }, dueDate: { not: null, lte: soon } },
        });
        if (due) {
          await notifyPermissionHolders("finance.manage", {
            type: "GENERAL",
            title: `${due} bill(s) overdue or due within 7 days`,
            linkUrl: "/admin/finance/expenses?payment=OPEN&range=this_fy",
          });
        }
        return { due };
      },
      opts,
    ),
  );

  results.push(
    await runJob(
      "finance.reconciliation",
      monday,
      async () => {
        const fromYmd = addDays(today, -35);
        const range = { from: startOf(fromYmd), to: startOf(today), fromKey: ymdKey(fromYmd), toKey: ymdKey(addDays(today, -1)) };
        const r = await runReconciliation(range);
        const critical = r.findings.filter((f) => f.severity === "critical");
        if (critical.length) {
          await notifyPermissionHolders("finance.manage", {
            type: "GENERAL",
            title: `Finance reconciliation: ${critical.length} critical finding(s)`,
            body: critical.map((f) => f.title).join(" · ").slice(0, 400),
            linkUrl: "/admin/finance/closing",
          });
        }
        return { findings: r.findings.map((f) => ({ check: f.check, severity: f.severity, count: f.count })), checks: r.checks.filter((c) => !c.matches).length };
      },
      opts,
    ),
  );

  return results;
}

export async function recentFinanceJobRuns(limit = 30) {
  return prisma.jobRun.findMany({ where: { job: { startsWith: "finance." } }, orderBy: { startedAt: "desc" }, take: limit });
}
