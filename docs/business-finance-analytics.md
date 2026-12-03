# Business analytics, finance & profitability

`/admin/finance`, added 2026-12-03 ("Prompt B"). This layer sits on top of the existing app: it reads the real Payment, StudentPackage, Booking, TeacherEarning and CounsellingRequest records. It is not a separate system, and there is no mock data anywhere in it.

## 1. Audit: what existed and what was reused

| Need | Source of truth (existing) | Notes |
|---|---|---|
| Collections | `Payment` (status PAID / PARTIALLY_REFUNDED / REFUNDED) | Capture date = `capturedAt ?? verifiedAt ?? updatedAt`. The reconciliation check flags rows that fall back to `updatedAt`. |
| Package sales, list price, discounts, tax | `StudentPackage` (`basePriceMinor`, `cycleDiscountMinor`, `promoDiscountMinor`, `taxMinor`, `activatedAt`) | Columns added by `20261203220000_fee_payment_system` (fee/payment system). |
| Refunds | `PaymentRefund` (PROCESSED) | Falls back to legacy `Payment.refundedMinor` only when a payment has no refund rows. |
| Recognised revenue, 70/30 split | `TeacherEarning` (signed; a REVERSAL row is negative) | Each class snapshots `teacherShareBps`, so changing a rate never rewrites history. |
| Gateway fees | Razorpay `Payment.rawPayload.payload.payment.entity.fee` plus GATEWAY-category expenses | A platform expense. It is never deducted from the teacher share. |
| Students, classes | `StudentProfile`, `Booking` | |
| Leads, funnel | `CounsellingRequest` (+ stage events, demos), `Visitor`/`Session` analytics | |
| Jobs | `JobRun` (`lib/billing/jobs.ts runJob`) | Unique `(job, windowKey)`. |
| Ledger reconciliation | `ReconciliationIssue` | Counted on the finance dashboards. |
| Settings | `AppSetting` key `finance_policy` | |
| Audit | `AuditLog` via `recordAuditLog` | |

**New tables** (migration `20261203230000_business_analytics`). All of them are new. No existing table or column is changed.
- FinanceDepartment
- Employee
- SalaryRecord
- ExpenseCategory
- BusinessExpense
- MarketingCampaign
- MarketingCampaignMetric
- LeadAttribution
- TeacherPayout
- FinanceBudget
- FinancialPeriod

Revenue, collections and earnings are **never stored** here. They are derived on every read by `lib/finance/engine.ts`, so they can't drift from their source records.

## 2. Money and dates

- **Money.** Every amount is an integer number of paise. Percentages are basis points (1500 = 15%).
- **Rounding.** `applyBps` uses BigInt and rounds half away from zero.
- **Splits.** A split always sums exactly: platform = total − teacher.
- **Dates.** Business dates are Asia/Kolkata. Ranges are half-open `[from, to)`. The financial year runs April–March.
- **Previous period.** For the previous month, quarter or FY presets it is the previous calendar unit. For every other preset it is the same number of days immediately before.
- **Growth.** Growth % = (current − previous) ÷ |previous| × 100.
  - previous 0 and current 0 → 0%.
  - previous 0 and current > 0 → **"New"**.
  - previous 0 and current < 0 → **"N/A"**.
  - A loss shrinking from −₹10k to −₹5k reads as +50%.
- **Tone.** Expense tone is neutral, because spending more is not good or bad on its own.

## 3. Formulas (`lib/finance/profit.ts`, `aggregate.ts`)

```
Net collections        = captured payments − processed refunds          (cash basis, in the range)
Eligible collections   = net collections − tax collected
Recognised revenue     = Σ TeacherEarning.revenueMinor (earnedAt in range, reversals included)
Teacher share          = Σ teacherAmountMinor          (default 70%)
Platform commission    = Σ platformAmountMinor         (default 30%)
Platform revenue       = platform commission + demo fees (policy: PLATFORM)
Operating expenses     = salaries + marketing + gateway + hosting/software + operations + sales + counselling + other
Operating profit       = platform revenue − operating expenses          (the teacher share is not subtracted twice)
Margin on collections  = operating profit ÷ eligible collections × 100  ← the profit target is measured on this
Platform revenue margin= operating profit ÷ platform revenue × 100
Target profit          = eligible collections × target %
Unearned (deferred)    = package collections − refunds − tax − recognised revenue (balance, as of range end)
Pending teacher payout = Σ earnings to date − Σ PAID payouts
CPL = spend ÷ leads · CAC = spend ÷ new paying customers · ROAS = attributed net collections ÷ spend
ROI = (platform share of attributed collections − spend) ÷ spend × 100
```

These tests cover the formulas: `lib/finance/__tests__/finance.test.ts`, 48 tests. They include the brief's worked example (₹19,000 profit = 19% margin), the 70/30 split, discounts, partial refunds, zero revenue, a loss, profit exactly on target, a 12% vs 15% target, month-on-month edge cases, CAC/ROAS with zero denominators, duplicate attribution, payroll proration, IST/FY ranges, target history, the forecast and the alerts.

## 4. Accounting treatment and assumptions

These are configurable under **Settings**, not hard-coded:
- **Demo fees** count as platform revenue with no teacher share (`demoFeeTreatment`: PLATFORM / EXCLUDE).
- **GST on bills** is part of the cost (`expenseTaxTreatment`: COST / EXCLUDE as an input credit).
- **Mid-month joiners and leavers** are prorated by calendar days (`payrollProration`).
- **The profit target** is kept as an append-only history (effective-from month). Past months keep the target they had.

Documented, not configurable:
- **Prepaid money is a liability.** It becomes revenue only as classes are delivered.
- **Expired unused credits.** No breakage revenue is recognised. Their value stays in the unearned balance until there's an explicit policy for it.
- **Partial refunds** are dated by their processing date. A refund lands in the period it is processed, not the period of the original payment.
- **Expenses** are accrued by expense date. **Salaries** are accrued by payroll month, spread by day when a range covers part of a month. **Payouts** are cash settlements of an accrued liability, so they are not an expense.
- **Gateway fees.** Razorpay fees on payment records are counted automatically. A hand-entered GATEWAY expense in the same month raises a "possible double count" reconciliation warning.
- **Salaries** can only be entered through Payroll. The SALARIES expense category is refused, so salaries are never counted twice.
- **Attribution** is first-touch:
  - A lead belongs to the campaign whose `utm_campaign` it arrived with, or the one staff assigned.
  - Revenue counts only net payments inside the campaign's attribution window.
  - Each student counts as a customer once.
  - Campaigns without UTM tracking can use manually reported metrics. These are labelled "reported" and are never mixed with tracked numbers.
- **Forecasts** are always labelled "Forecast · not actuals" and are never stored next to actuals.

## 5. Integrity controls

- **No hard deletes.**
  - Expenses → VOID with a reason.
  - Salary records → VOID only when unpaid. Otherwise correct with a deduction.
  - Payouts → status transitions. PAID is final and needs a transfer reference. FAILED needs a reason.
- **Duplicate prevention** through unique keys:
  - `(employeeId, payrollMonth)`
  - `(recurringTemplateId, recurrencePeriod)`
  - `(mentorId, periodMonth)` for payouts
  - `(campaignId, metricDate, dataSource)`
  - `(periodMonth, group)` for budgets
  - JobRun `(job, windowKey)`
- **Payout claiming.** A payout claims its earnings with `updateMany … where payoutId is null` and checks the count inside a transaction. Two concurrent payouts can't settle the same earning.
- **Period lock.** While a month is CLOSED (`FinancialPeriod`), every finance write dated in it returns HTTP 423. Reopening needs `finance.close` and a reason (10+ characters).
- **Close snapshots.** Closing stores a P&L snapshot. `firstSnapshot` is never overwritten. The month-end screen shows the snapshot next to live figures, so a late change shows up as a visible difference.
- **Audit log.** Every create, update, void, status change, policy change, close/reopen and report download is written to the AuditLog.
- **Reconciliation** (read-only, Month-end → Reconciliation). It checks:
  - dashboard totals vs direct sums
  - delivered classes without an earning
  - earnings on cancelled classes
  - payouts ≠ their linked earnings + adjustment
  - captured payments on packages that never activated
  - over-refunds
  - possible double-counted gateway fees
  - captured payments without a capture date

## 6. RBAC (enforced on the server in every route; the UI only hides)

| Permission | What it gives | SUPER_ADMIN | FINANCE_MANAGER | ADMIN |
|---|---|---|---|---|
| finance.read | All dashboards except salaries | ✓ | ✓ | – |
| finance.manage | Expenses, budgets, departments, categories, settings/target | ✓ | ✓ | – |
| finance.close | Close/reopen a month | ✓ | – (grant per user) | – |
| payroll.read / payroll.manage | Employees and salary data | ✓ | ✓ | – |
| payouts.manage | Create / approve / pay teacher payouts | ✓ | ✓ | – |
| marketing.read / marketing.manage | Campaigns, metrics, lead attribution | ✓ | ✓ | – |
| reports.export | CSV / Excel / print-to-PDF downloads | ✓ | ✓ | – |
| payments.read (existing) | The payment table | | | |

- Every report is also checked against its own permission. The salary report needs `payroll.read`.
- Finance routes are rate-limited per user. Reports allow 30 per minute; everything else allows 240 per minute.

## 7. Screens

The app nav has one entry, **Business & Finance**. Inside it, a tab bar with a sliding indicator leads to these screens:

- **Overview.** The target hero, alerts, 27 KPI cards and the revenue split. KPI cards count up and show a delta chip with a formula tooltip; each links to its detail screen. It also has 6- or 12-month trends and a month-on-month table.
- **Students.** KPIs, the cohort enrollment funnel, nine breakdowns with grade/package filters, and retention.
- **Revenue.** The fee→cash waterfall, earned vs prepaid, daily chart, product/grade/subject/teacher breakdowns, and the payment table with search, filters and pagination.
- **Teachers.** Earnings per teacher, a detail page showing the class-by-class calculation, and the payout workflow.
- **Team & Payroll.** Payroll for a month (generate / pay / adjust / void), employees, and departments.
- **Marketing.** KPIs, best and poor campaigns, the campaign table (tracked vs reported) with a metrics drawer, and a by-channel view.
- **Expenses.** The register (filters, receipts, recurring, void) and its KPIs.
- **Profitability.** The P&L statement, target panel, alerts, and monthly profit and margin.
- **Budget & Forecast.** Budget vs actual per line with editable plans. The forecast recomputes live and is clearly labelled.
- **Reports.** 19 reports. Each can be viewed and printed (clean A4 landscape, so it can be saved as PDF) or downloaded as Excel or CSV. Exports include the range, generation time, currency and definitions. CSV is guarded against formula injection.
- **Month-end.** The 13-month strip, an 11-step checklist with live evidence, close/reopen, snapshot vs live, history, reconciliation and the job runs.
- **Settings.** The profit target (with history), the accounting rules and expense categories.

Motion uses CSS only:
- Rise-in with a stagger, shimmer skeletons, bar grow and drawer slide.
- The count-up uses requestAnimationFrame.
- `prefers-reduced-motion` turns all of it off.

Charts:
- recharts, lazy-loaded. Brand lime for a single series. Teacher is blue `#2a78d6`, platform is orange `#eb6834`. A target is a dashed neutral line.
- At most 3 series per chart and never a second y-axis.
- Months with no records are gaps, never zeros.

## 8. Background jobs (`lib/finance/jobs.ts`, `/api/cron/finance`)

The Vercel cron runs `30 2 * * *` (08:00 IST). It calls GET with `Bearer CRON_SECRET`. "Run now" calls POST and needs `finance.manage`. Each job runs once per window:

| Job | Window | What it does |
|---|---|---|
| finance.recurring-expenses | day | Posts this month's copy of each recurring expense (idempotent; skips closed months) |
| finance.monthly-summary | previous month (IST day 1–5) | Notifies `finance.read` holders that the summary is ready and whether the target was met; critical alerts go to `finance.manage` |
| finance.payroll-reminder | month (from the 25th) | Monthly staff with no salary record → `payroll.manage` |
| finance.payout-reminder | week | Open payouts / unsettled past earnings → `payouts.manage` |
| finance.unpaid-bills | week | Bills overdue or due in 7 days → `finance.manage` |
| finance.reconciliation | week | Last 35 days; critical findings → `finance.manage` |

Notifications and emails never contain amounts. They link to the screen, and the screen enforces its own permission.

## 9. Lead attribution capture

- The public site already captures first-touch attribution in the browser (`lib/analytics/attribution.ts`). That covers UTM parameters, first landing page, first referrer and source, first-seen time and conversion page. The lead forms send it as `attribution` (`lib/validation/leads.ts attributionSchema`).
- `ingestWebsiteLead` now also writes a `LeadAttribution` row (`recordLeadAttribution`). The row links the lead to the campaign whose `utm_campaign` matches.
- Recording it is best-effort, so a lead is never lost because attribution failed.
- Leads without UTM tracking can be assigned to a campaign by hand (`PUT /api/admin/finance/leads/:id/attribution`).
- Creating or editing a campaign auto-links existing leads that have a matching `utm_campaign`.

## 10. Migration plan

1. Apply `20261203220000_fee_payment_system` first. It belongs to the fee/payment system, and this engine reads its columns.
2. Apply `20261203230000_business_analytics`. It contains:
   - new enums, tables and foreign keys only
   - permission rows and role grants
   - 15 default expense categories and 8 departments
   
   Everything after the table creation is idempotent (`ON CONFLICT DO NOTHING`). Verified offline: all 41 migrations apply in order on PGlite.
3. Deploy. Before step 2, the finance API answers 503 "finance tables aren't set up", and the screens say so. Nothing else in the app is affected.
4. Set `CRON_SECRET` (already used by the blog cron) and, for receipts, `BLOB_READ_WRITE_TOKEN`.

There is no need to run `prisma db seed`. The migration inserts the permissions, and the seed's role step resets grants.

## 11. Production checklist

- [ ] Both migrations applied, in order.
- [ ] Grant `finance.close` to whoever signs off month-end.
- [ ] Add employees and run payroll for the current month.
- [ ] Enter recurring costs (hosting, software, rent) as monthly expenses.
- [ ] Create campaigns with `utm_campaign` values and link marketing expenses to them.
- [ ] Put each campaign's `utm_campaign` on its ad links (section 9).
- [ ] Confirm the policy choices under Settings (demo fees, GST on bills).
- [ ] After the first month: run the reconciliation, then close the month.
- [ ] Receipts are stored as public, unguessable Vercel Blob URLs (same as the other uploads in the app). If they ever need to be private, move them to private blobs behind a signed route.
