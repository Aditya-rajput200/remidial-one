# RemedialOne — Fee, Payment, Subscription & Class-Credit System

Audit, design and delivery log for the fee/payment brief of 2026-12-03.
This extends Phase 4 of `docs/enhancement-audit-and-plan.md`; it does not
replace it.

---

## 1. Audit — what already exists

**Stack.** Next.js 16 (App Router, route handlers under `app/api`), React 19,
Prisma 7 + Postgres (live Neon), Zod validation, Resend email, Vitest. No
queue; scheduled work is Vercel Cron hitting authenticated routes
(`CRON_SECRET` bearer, same pattern as `/api/admin/blog/ai/cron`).

**Auth / RBAC.** Session cookie → `requireUser` / `requirePermission`
(`lib/auth/rbac.ts`). Permission keys live in `lib/auth/permissions.ts` and are
seeded into `RolePermission`. Roles already include `PARENT`, `MENTOR`
(teacher), `STUDENT`, `ADMIN`, `SUPER_ADMIN`, `FINANCE_MANAGER`, `COUNSELOR`.
Ownership (own child, own class) is checked in the service layer, not by
permissions.

**People.** `User` + `StudentProfile` (with `studentCode`), `ParentProfile`,
`ParentChildLink` (APPROVED gate), `MentorProfile` (teacher, `teacherCode`).
Multiple children per parent already works (`lib/parents/overview.ts`,
`ParentChildPicker`). **No new Student/Parent/Teacher tables are needed.**

**Classes.** `Booking` is the class. `StudentSubjectRequirement` carries the
teacher assignment. Scheduling (`lib/classes/scheduling.ts`) already checks
teacher conflicts and calls `resolveCoverage` — the advance-payment gate.
Completion happens when the teacher files a `ClassReport`
(`lib/classes/reports.ts`): PRESENT/LATE → `COMPLETED`, ABSENT → `NO_SHOW`.
Admins can also mark a booking complete (`app/api/bookings/[id]`).

**Payments (Phase 4, already live).**

| Model | Role today | Maps to brief entity |
| --- | --- | --- |
| `Package` | Admin catalog (name, class count, price, validity, subjects) | **FeePlan** |
| `StudentPackage` | A package sold to one student; price/count **snapshotted** | **StudentPackage / StudentSubscription / PackageCreditLot** |
| `Payment` | One payment attempt, integer paise, `providerPaymentId` unique | **PaymentOrder + Payment** |
| `PaymentWebhookEvent` | Webhook dedupe by provider event id | unique webhook processing |
| `Invoice` | Receipt, gapless `invoice_number_seq` | **Invoice** |
| `AuditLog` | Immutable audit trail | **AuditLog** |
| `Notification` | In-app notifications | **Notification** |
| `AppSetting` | Key/value admin config | configuration store |
| `LearningPlan(Fee)` | Advertised Plan A / A+ hourly rates by class | pricing reference |

Gateway: Razorpay over plain `fetch` (no SDK), **Payment Links only** —
counsellor assigns a package, parent gets an emailed link. The webhook
(`lib/payments/webhook.ts`) is the only activator and has four guards
(HMAC on raw body, event-id dedupe, re-fetch from Razorpay, amount match).
Refunds are *recorded* from `refund.processed` but cannot be issued in-app.
Class balance is **derived** from bookings (scheduled/completed/no-show).

## 2. Gaps against the brief

1. No parent self-serve purchase and no Standard Checkout (orders + `checkout.js`
   + signature verify). Parents can only pay a link a counsellor sent.
2. No billing cycles (single / weekly / monthly / prepaid) and no discount
   engine or promo codes; no price history.
3. No immutable class-credit ledger, no wallet, no per-lot expiry processing.
4. **No teacher earnings at all** (the old mock `mentor/earnings` was deleted),
   no revenue-share config, no payouts.
5. No fee reminders (templates exist, nothing calls them) and no billing cron.
6. No payment event history (status overwritten in place), no refund records,
   no reconciliation.
7. Invoice has no discount/tax/seller details.
8. Admin UI: catalog + summary only; no transaction table, export, payouts,
   wallet adjustments or reconciliation views.

## 3. Design decisions

**Reuse, don't duplicate.** `Package` *is* the fee plan; each sale stays a
`StudentPackage`, which is also the **credit lot** (own count, own validity,
own revenue). Weekly/monthly "subscriptions" are lots with a billing cycle and
a renewal chain (`renewalOfId`) — renewal is manual by default, as the brief
requires. A single class is a one-credit lot. This keeps the existing
scheduling gate, receipts and counsellor flow working unchanged.

**Money.** Integer paise everywhere. Percentages are **basis points** (bps,
1% = 100). Rounding policy (documented in `lib/finance/money.ts`):
- `applyBps(amount, bps)` rounds **half-up** to the nearest paisa.
- Discount = `applyBps(base, discountBps)`, capped by any max-discount; final =
  base − discount.
- Teacher share = `applyBps(revenue, teacherShareBps)`; platform share =
  revenue − teacher share, so the two always sum exactly to the revenue.
- Package revenue is allocated per class with the **largest-remainder** rule:
  each class gets `floor(R/n)` and the first `R mod n` consumptions get one
  extra paisa, so `n` classes recognise exactly `R`.

**Revenue recognition.** Eligible teaching revenue of a lot = amount paid −
tax. Nothing is earned at purchase. Each consumption recognises one allocated
slice; teacher earning and platform commission are written in the **same
database transaction** as the credit deduction. Credits beyond the purchased
count (admin credits) carry ₹0 revenue. Expired credits are platform
breakage, never teacher income.

**Revenue share.** `RevenueShareConfig` rows are immutable and effective-dated
(default row + per-teacher overrides). Each `TeacherEarning` snapshots the bps
it was computed with. Gateway fees are platform costs — never deducted from
the teacher's share.

**Ledger.** `WalletTransaction` is append-only, one row per credit movement,
with a unique `idempotencyKey` (`purchase:<lot>`, `booking:<id>:consume:<n>`,
`expire:<lot>`, …) so retries and double clicks can't double-apply.
`ClassWallet` holds a cached balance under a row lock; reconciliation compares
it to the ledger, which is authoritative.

**No-show.** Admin policy (`billing_policy.noShowPolicy`): `DEDUCT` (default —
matches today's derived balance) or `NO_DEDUCT`. A teacher editing a report
from PRESENT to ABSENT re-syncs: the deduction (and earning) is reversed with
compensating rows, never by editing history.

**Payment states.** `PAID` is the captured state (kept for compatibility —
every existing query uses it). Added: `AUTHORIZED`, `PARTIALLY_REFUNDED`,
`CANCELLED`, `EXPIRED`. Every transition writes a `PaymentEvent`.

**Activation** is one shared, idempotent function used by both the checkout
verify route and the webhook — whichever arrives first activates; the other is
a no-op. Only Razorpay-confirmed `captured` payments activate (an `authorized`
payment is captured server-side first).

**UPI / QR.** Standard Checkout shows UPI intent/collect and, on desktop, a
transaction-specific UPI QR when UPI is enabled on the Razorpay account. We do
**not** build a static QR flow; nothing is ever activated from the client.

## 4. New / changed schema (migration `20261203220000_fee_payment_system`, additive)

- Enums: `FeeBillingCycle`, `WalletTransactionType`, `TeacherEarningKind`,
  `TeacherPayoutStatus`, `PaymentRefundStatus`, `FeeReminderStatus`,
  `ReconciliationSeverity`, `ReconciliationIssueStatus`, `JobRunStatus`;
  `PaymentStatus` gains 4 values.
- `Package` + `billingCycle`, `discountBps`, `gradeFrom/To`,
  `classDurationMinutes`, `selfServe`, `sortOrder`.
- `StudentPackage` + `billingCycle`, `basePriceMinor`, `cycleDiscountMinor`,
  `promoDiscountMinor`, `discountRuleId`, `promoCode`, `taxMinor`,
  `packageRevisionId`, `renewalOfId`, `purchasedById`.
- `Payment` + `checkout`, `method`, `authorizedAt`, `capturedAt`, index on
  `providerOrderId`.
- `Invoice` + `subtotalMinor`, `discountMinor`, `taxMinor`, `taxBreakdown`,
  `sellerSnapshot`, `paymentMethod`.
- New: `PackageRevision` (FeePlanVersion), `DiscountRule`, `PaymentEvent`,
  `PaymentRefund`, `ClassWallet`, `WalletTransaction`, `RevenueShareConfig`,
  `TeacherEarning`, `TeacherPayout`, `FeeReminder`, `ReconciliationRun`,
  `ReconciliationIssue`, `JobRun`.

**Migration risks.** Additive only — no column drops, no type changes, no
backfill inside the migration. `ALTER TYPE … ADD VALUE` is used for
`PaymentStatus`; the new values are not referenced in the same migration.
Existing ACTIVE lots have no ledger rows: a guarded, idempotent backfill
(admin → Finance → Reconciliation → "Open legacy ledgers") opens them and
records historical consumptions **without** creating teacher earnings (those
classes may already have been paid outside the system).

## 5. Implementation sequence

1. Audit (this doc) · 2. Schema + migration · 3. Money/discount engine + tests ·
4. Razorpay orders/checkout/verify + shared activation · 5. Webhook upgrades
(order.paid, refunds, events) · 6. Ledger + completion hook + earnings ·
7. Parent / student / teacher UI · 8. Payouts · 9. Reminders + cron ·
10. Admin finance console · 11. Refunds + invoices · 12. Reconciliation ·
13. Tests · 14. Production-readiness notes.

---

## Delivery log

### 2026-12-03 — phases 1–14 implemented (migration NOT yet applied)

**Coordination.** A parallel session built the business-finance module
(`docs/business-finance-analytics.md`, `/admin/finance`, `lib/finance/*`,
migration `20261203230000_business_analytics`). Agreed split: this module owns
fees, checkout, the credit ledger, `TeacherEarning`, reminders, billing
reconciliation and `JobRun`; finance owns `TeacherPayout` (monthly
settlement — it sets `TeacherEarning.payoutId`), expenses and profit. The
finance engine reads `TeacherEarning`, the `StudentPackage` pricing columns
and `PaymentRefund`. So teacher payout *approval / mark-paid* lives in
`/admin/finance`, not here.

**Where things are**

| Area | Code | UI |
| --- | --- | --- |
| Money maths, discounts, allocation, 70:30 | `lib/billing/money.ts`, `policy.ts`, `rules.ts` | — |
| Checkout (orders, verify) | `lib/billing/checkout.ts`, `lib/payments/razorpay.ts` | `/parent/payments` |
| Activation (shared webhook/verify/sync) | `lib/billing/activation.ts`, `lib/payments/webhook.ts` | — |
| Ledger, earnings, expiry, adjustments | `lib/billing/ledger.ts`, `completion.ts` (hooked into `lib/classes/reports.ts` + teacher "mark complete") | `/admin/billing?tab=student` |
| Refunds | `lib/billing/refunds.ts` | transaction drawer |
| Reminders | `lib/billing/reminders.ts` | `/admin/billing?tab=reminders` |
| Reconciliation, jobs, status sync | `lib/billing/reconcile.ts`, `jobs.ts`, `automation.ts`, `/api/cron/billing` | `/admin/billing?tab=reconciliation` |
| Teacher earnings | `lib/billing/queries.ts` | `/mentor/earnings` |
| Student view | — | `/student/fees` |
| Invoices | `lib/payments/invoices.ts` | `/payments/receipt/[id]` (Download PDF = browser Save-as-PDF) |

**API (adapted to existing conventions).** `/api/fee-plans` → `/api/admin/billing/plans[/id]`
(+`/preview`), parent plan list is part of `/api/billing/students/[id]`;
`/api/payments/create-order`, `/verify`, `/history`, `/[id]`; webhook stays at
`/api/payments/webhook`; wallet → `/api/billing/students/[id]` + `/transactions`,
`/api/admin/billing/wallet/[studentId]`, `/wallet/adjust`,
`/packages/[id]/extend`; `/api/teacher/earnings`;
`/api/admin/billing/{overview,payments,payments/[id],payments/[id]/refund,discounts,revenue-share,earnings,reminders,reconciliation,settings}`.
Invoices: `/payments/receipt/[id]` (existing, per-record access control).

**Permissions** (new keys; run `npx prisma db seed` after deploy):
`fees.manage` (ADMIN, SUPER_ADMIN), `wallet.adjust` (SUPER_ADMIN only),
`billing.reconcile` (ADMIN, FINANCE_MANAGER, SUPER_ADMIN). Refunds stay on
`payments.refund` (SUPER_ADMIN only). Parents/students/teachers are
ownership-checked, not permission-checked.

**Verified**
- `tsc` clean for all billing code; `eslint` clean; `vitest` 452/452
  (47 new: the brief's three financial test cases, rounding, discounts,
  tax, profitability, reminder schedules, dedupe keys, state machine).
- Migration replayed with all 39 earlier migrations in PGlite; CHECK
  constraints and immutability triggers proven to reject bad rows.
- `scripts/billing-e2e.ts`: **54/54** end-to-end checks against a real
  Postgres (PGlite socket) with a fake Razorpay — checkout pricing, invalid
  signature, duplicate verify/webhook/replay, out-of-order failure, amount
  mismatch, 8-class deduction with ₹4,000 / ₹2,800 / ₹1,200, double
  completion, cancellation, no-show reversal, DB-level immutability, versioned
  shares, adjustment idempotency, partial refund + credit reversal, failed
  refund reinstatement, reminder thresholds + dedupe, expiry + extension,
  lost-webhook status sync, job dedupe, reconciliation detect + auto-resolve,
  cross-family access denial.
- All new pages/routes compile on `next dev` (unauthenticated: 307/401).

**Not verified / not done — be explicit**
- Nothing has run against real Razorpay (no keys set). Do a full test-mode
  payment, UPI QR, refund and webhook delivery before going live.
- `next build` not run (a dev server was running on the same `.next`).
- Payout approval/mark-paid: owned by `/admin/finance` (see above).
- Reminder templates are code-defined, not admin-editable; WhatsApp is not
  connected (toggle forced off). Excel export is CSV (opens in Excel).
- Earning ADJUSTMENT rows have no UI (needed e.g. to pay a teacher for an
  admin-granted free class, or a no-show re-marked completed after an unpaid
  no-show — reconciliation flags these).
- Single-class "book first, pay later" isn't modelled: a single class is a
  1-credit lot bought before scheduling (the scheduling gate already
  requires a paid credit).
- Rate limiting is the existing per-instance in-memory limiter.

**Deploy steps (in order — the order matters)**
1. Apply `20261203220000_fee_payment_system` (additive). **The regenerated
   Prisma client must not run against a DB without it**: existing writes that
   return full rows (e.g. `refreshPackageStatus`, demo-booking payments) name
   the new columns and would fail.
2. `npx prisma db seed` (new permission keys).
3. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
   `CRON_SECRET`, `RESEND_API_KEY`; point the Razorpay webhook at
   `/api/payments/webhook` with the events listed in `.env.example`; enable
   UPI on the Razorpay account for UPI/QR.
4. Deploy (`vercel.json` adds a daily 07:30 IST `/api/cron/billing`; call it
   hourly from an external scheduler if faster payment sync is wanted).
5. `/admin/billing → Settings`: fill invoice details; review discount defaults.
6. `/admin/billing → Fee plans`: create plans, tick "Parents can buy".
7. `/admin/billing → Reconciliation → Open legacy ledgers` (or let it happen
   per student on their next completed class), then "Run reconciliation".

**Running the e2e harness:** start any throwaway Postgres with all
migrations applied, then
`BILLING_E2E_DATABASE_URL=postgresql://…@127.0.0.1:<port>/… npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/billing-e2e.ts`.
It refuses non-localhost URLs.
