/**
 * End-to-end checks of the fee / payment / class-credit system against a REAL
 * Postgres with every migration applied — but never the production database.
 *
 *   1. Start a throwaway database (e.g. PGlite socket server, or a local
 *      Postgres) with all migrations replayed.
 *   2. BILLING_E2E_DATABASE_URL=postgresql://postgres@127.0.0.1:54329/postgres \
 *        npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/billing-e2e.ts
 *
 * Razorpay's HTTP API is replaced by an in-memory fake (global fetch), so no
 * network calls are made and no keys are needed. The script refuses to run
 * against anything but localhost.
 */
import { createHmac, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

const url = process.env.BILLING_E2E_DATABASE_URL ?? "";
const host = (() => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
})();
if (!["127.0.0.1", "localhost"].includes(host)) {
  console.error("Refusing to run: BILLING_E2E_DATABASE_URL must point at a local throwaway database.");
  process.exit(2);
}
process.env.DATABASE_URL = url;
process.env.RAZORPAY_KEY_ID = "rzp_test_e2e";
process.env.RAZORPAY_KEY_SECRET = "e2e_key_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "e2e_webhook_secret";
delete process.env.RESEND_API_KEY;

// One connection: PGlite is single-session, and it also proves nothing here
// depends on parallel connections for correctness.
const base = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 1 }) });
// Test-infra shim: the PGlite socket server drops the session after ANY SQL
// error (a real Postgres doesn't). The app deliberately catches unique
// violations for dedupe, so the next query would hit a dead socket. Retry
// once on P1017 "connection closed" — the failed attempt never reached the
// server, so the retry can't double-apply anything.
const prisma = base.$extends({
  query: {
    async $allOperations({ args, query }) {
      try {
        return await query(args);
      } catch (e) {
        if ((e as { code?: string }).code === "P1017") return query(args);
        throw e;
      }
    },
  },
}) as unknown as PrismaClient;
(globalThis as { __prisma?: PrismaClient }).__prisma = prisma;

// ---------------------------------------------------------------------------
// Fake Razorpay
// ---------------------------------------------------------------------------
type FakePayment = { id: string; order_id: string; amount: number; currency: string; status: string; method: string; amount_refunded: number };
const rz = { orders: new Map<string, { id: string; amount: number; currency: string; receipt: string }>(), payments: new Map<string, FakePayment>(), refundFails: false };
let seq = 0;
const RUN = randomUUID().replace(/-/g, "").slice(0, 8);
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = String(input);
  if (!u.startsWith("https://api.razorpay.com/v1")) return realFetch(input, init);
  const p = u.replace("https://api.razorpay.com/v1", "");
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  let m: RegExpMatchArray | null;
  if (p === "/orders" && init?.method === "POST") {
    const id = `order_E2E${RUN}x${++seq}`;
    rz.orders.set(id, { id, amount: body.amount, currency: body.currency, receipt: body.receipt });
    return json(200, { id, amount: body.amount, amount_paid: 0, currency: body.currency, receipt: body.receipt, status: "created" });
  }
  if ((m = p.match(/^\/orders\/([^/]+)\/payments$/))) return json(200, { items: [...rz.payments.values()].filter((x) => x.order_id === m![1]) });
  if ((m = p.match(/^\/payments\/([^/]+)\/capture$/))) {
    const pay = rz.payments.get(m[1])!;
    pay.status = "captured";
    return json(200, pay);
  }
  if ((m = p.match(/^\/payments\/([^/]+)\/refund$/))) {
    if (rz.refundFails) return json(400, { error: { description: "Refund declined by fake bank" } });
    const pay = rz.payments.get(m[1])!;
    pay.amount_refunded += body.amount;
    return json(200, { id: `rfnd_E2E${RUN}x${++seq}`, payment_id: pay.id, amount: body.amount, currency: "INR", status: "processed" });
  }
  if ((m = p.match(/^\/payments\/([^/]+)$/))) {
    const pay = rz.payments.get(m[1]);
    return pay ? json(200, pay) : json(404, { error: { description: "not found" } });
  }
  return json(404, { error: { description: `fake razorpay: no route ${p}` } });
}) as typeof fetch;

/** Simulates the parent paying an order inside Checkout. */
function payOrder(orderId: string, opts: { status?: "captured" | "authorized" | "failed"; amount?: number } = {}) {
  const order = rz.orders.get(orderId)!;
  const id = `pay_E2E${RUN}x${++seq}`;
  rz.payments.set(id, { id, order_id: orderId, amount: opts.amount ?? order.amount, currency: order.currency, status: opts.status ?? "captured", method: "upi", amount_refunded: 0 });
  const signature = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!).update(`${orderId}|${id}`).digest("hex");
  return { paymentId: id, signature };
}
function webhook(event: string, payload: Record<string, unknown>) {
  const raw = JSON.stringify({ event, payload });
  return { rawBody: raw, signature: createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!).update(raw).digest("hex"), eventId: `evt_${randomUUID()}` };
}

// ---------------------------------------------------------------------------
// Tiny assertion runner
// ---------------------------------------------------------------------------
let passed = 0;
const failures: string[] = [];
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) passed += 1;
  else failures.push(`${name}${detail !== undefined ? ` — got ${JSON.stringify(detail)}` : ""}`);
}
async function rejects(name: string, fn: () => Promise<unknown>, match?: RegExp) {
  try {
    await fn();
    failures.push(`${name} — expected an error`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    check(name, !match || match.test(msg), msg);
  }
}
const R = (rupees: number) => rupees * 100;

async function main() {
  const { createCheckoutOrder, verifyCheckoutPayment } = await import("@/lib/billing/checkout");
  const { handleRazorpayWebhook } = await import("@/lib/payments/webhook");
  const { completeBookingWithLedger } = await import("@/lib/billing/completion");
  const { syncBookingConsumption, loadWalletSummary, adminAdjustCredits, expireLapsedLots, extendLotValidity } = await import("@/lib/billing/ledger");
  const { initiateRefund } = await import("@/lib/billing/refunds");
  const { runFeeReminders } = await import("@/lib/billing/reminders");
  const { runReconciliation } = await import("@/lib/billing/reconcile");
  const { syncPendingPayments } = await import("@/lib/billing/automation");
  const { runJob } = await import("@/lib/billing/jobs");
  const { assertCanViewStudentBilling } = await import("@/lib/billing/queries");
  const { DEFAULT_BILLING_POLICY } = await import("@/lib/billing/policy");
  const { addRevenueShare } = await import("@/lib/billing/admin");

  // --- Seed -------------------------------------------------------------
  const mkUser = (role: "PARENT" | "STUDENT" | "MENTOR" | "SUPER_ADMIN", name: string) =>
    prisma.user.create({ data: { email: `${name.toLowerCase().replace(/\s/g, "")}-${randomUUID().slice(0, 6)}@e2e.test`, passwordHash: "x", role, name, status: "ACTIVE" } });
  const admin = await mkUser("SUPER_ADMIN", "Admin");
  const parentU = await mkUser("PARENT", "Parent One");
  const otherParentU = await mkUser("PARENT", "Parent Two");
  const studentU = await mkUser("STUDENT", "Asha");
  const mentorU = await mkUser("MENTOR", "Teacher T");
  const parent = await prisma.parentProfile.create({ data: { userId: parentU.id } });
  await prisma.parentProfile.create({ data: { userId: otherParentU.id } });
  const student = await prisma.studentProfile.create({ data: { userId: studentU.id, grade: "Class 9" } });
  await prisma.parentChildLink.create({ data: { parentId: parent.id, studentId: student.id, status: "APPROVED" } });
  const mentor = await prisma.mentorProfile.create({ data: { userId: mentorU.id, status: "ACTIVE" } });
  const subject = await prisma.subject.create({ data: { slug: `maths-${randomUUID().slice(0, 8)}`, name: "Maths", shortDescription: "x", icon: "x" } });

  const plan = (name: string, billingCycle: "PREPAID" | "MONTHLY" | "WEEKLY" | "SINGLE_CLASS", classCount: number, price: number, extra: object = {}) =>
    prisma.package.create({ data: { name, billingCycle, classCount, priceMinor: R(price), validityDays: 60, selfServe: true, kind: billingCycle === "MONTHLY" ? "MONTHLY" : "FIXED_CLASSES", ...extra } });
  const prepaid = await plan("20 classes", "PREPAID", 20, 10000);
  const monthly = await plan("Monthly", "MONTHLY", 8, 10000, { validityDays: 30 });
  const weekly = await plan("Weekly", "WEEKLY", 2, 2500, { validityDays: 7 });
  const counsellorOnly = await plan("Hidden", "PREPAID", 5, 3000, { selfServe: false });

  // --- Pricing: weekly 2%, monthly 5% from the server --------------------
  const wk = await createCheckoutOrder(parentU, { studentId: student.id, planId: weekly.id });
  check("weekly 2% discount → ₹2,450", wk.amountMinor === R(2450), wk.amountMinor);
  const mo = await createCheckoutOrder(parentU, { studentId: student.id, planId: monthly.id });
  check("monthly 5% discount → ₹9,500", mo.amountMinor === R(9500), mo.amountMinor);
  const wk2 = await createCheckoutOrder(parentU, { studentId: student.id, planId: weekly.id });
  check("re-opening checkout reuses the live order (no duplicate payable order)", wk2.orderId === wk.orderId);

  // --- Authorization ------------------------------------------------------
  await rejects("unlinked parent cannot buy for someone else's child", () => createCheckoutOrder(otherParentU, { studentId: student.id, planId: prepaid.id }), /not found/i);
  await rejects("unlinked parent cannot view another family's fees", () => assertCanViewStudentBilling(otherParentU, student.id), /not found/i);
  await rejects("counsellor-only plan is not self-serve", () => createCheckoutOrder(parentU, { studentId: student.id, planId: counsellorOnly.id }), /isn't available/i);
  check("student may view own fees", (await assertCanViewStudentBilling(studentU, student.id)) === "student");

  // --- Prepaid purchase via Checkout --------------------------------------
  const order = await createCheckoutOrder(parentU, { studentId: student.id, planId: prepaid.id });
  check("prepaid has no default discount", order.amountMinor === R(10000), order.amountMinor);
  const bad = payOrder(order.orderId);
  await rejects("invalid checkout signature is refused", () => verifyCheckoutPayment(parentU, { orderId: order.orderId, providerPaymentId: bad.paymentId, signature: "0".repeat(64) }), /couldn't verify/i);
  check("refused signature activated nothing", (await loadWalletSummary(student.id)).available === 0);

  const paid = payOrder(order.orderId);
  const v1 = await verifyCheckoutPayment(parentU, { orderId: order.orderId, providerPaymentId: paid.paymentId, signature: paid.signature });
  check("verified checkout → PAID with invoice", v1.status === "PAID" && Boolean(v1.invoiceId), v1);
  let w = await loadWalletSummary(student.id);
  check("20 credits added", w.available === 20, w.available);

  const v2 = await verifyCheckoutPayment(parentU, { orderId: order.orderId, providerPaymentId: paid.paymentId, signature: paid.signature });
  check("second verify is a no-op", v2.status === "PAID");
  const wh = await handleRazorpayWebhook(webhook("payment.captured", { payment: { entity: { id: paid.paymentId, order_id: order.orderId, amount: R(10000), currency: "INR" } } }));
  check("webhook after verify → 200 already paid", wh.status === 200, wh);
  const dupDelivery = webhook("order.paid", { payment: { entity: { id: paid.paymentId, order_id: order.orderId } }, order: { entity: { id: order.orderId } } });
  await handleRazorpayWebhook(dupDelivery);
  const replay = await handleRazorpayWebhook(dupDelivery);
  check("replayed webhook delivery is deduplicated", replay.body.duplicate === true, replay.body);
  w = await loadWalletSummary(student.id);
  check("duplicate events never duplicate credits", w.available === 20, w.available);
  const late = await handleRazorpayWebhook(webhook("payment.failed", { payment: { entity: { id: paid.paymentId, order_id: order.orderId, error_description: "late" } } }));
  const pRow = await prisma.payment.findFirstOrThrow({ where: { providerOrderId: order.orderId } });
  check("out-of-order failure never undoes a capture", pRow.status === "PAID" && late.status === 200, pRow.status);
  const purchaseRows = await prisma.walletTransaction.count({ where: { studentPackageId: pRow.studentPackageId!, type: "PACKAGE_PURCHASE" } });
  check("exactly one purchase ledger row", purchaseRows === 1, purchaseRows);
  check("payment event history recorded", (await prisma.paymentEvent.count({ where: { paymentId: pRow.id } })) >= 2);
  const inv = await prisma.invoice.findUniqueOrThrow({ where: { paymentId: pRow.id } });
  check("invoice snapshot carries seller details + totals", inv.totalMinor === R(10000) && inv.sellerSnapshot !== null);

  // --- Wrong amount at the gateway is refused ------------------------------
  const wOrder = await createCheckoutOrder(parentU, { studentId: student.id, planId: weekly.id });
  const short = payOrder(wOrder.orderId, { amount: 100 });
  await rejects("amount mismatch is refused", () => verifyCheckoutPayment(parentU, { orderId: wOrder.orderId, providerPaymentId: short.paymentId, signature: short.signature }), /doesn't match/i);

  // --- Class completion: deduction + 70:30 earnings ------------------------
  const lotId = pRow.studentPackageId!;
  const past = (i: number) => new Date(Date.now() - (30 - i) * 3_600_000);
  const bookings: Awaited<ReturnType<typeof prisma.booking.create>>[] = [];
  for (let i = 0; i < 9; i += 1) {
    bookings.push(await prisma.booking.create({ data: { studentId: student.id, mentorId: mentor.id, subjectId: subject.id, scheduledAt: past(i), status: "CONFIRMED", studentPackageId: lotId } }));
  }
  for (const b of bookings.slice(0, 8)) await completeBookingWithLedger(b.id, mentorU.id);
  w = await loadWalletSummary(student.id);
  check("8 completed classes → 12 credits left", w.available === 12, w.available);
  const earn = await prisma.teacherEarning.aggregate({ where: { mentorId: mentor.id }, _sum: { revenueMinor: true, teacherAmountMinor: true, platformAmountMinor: true } });
  check("Test Case 3: recognised ₹4,000", earn._sum.revenueMinor === R(4000), earn._sum);
  check("Test Case 3: teacher ₹2,800 / platform ₹1,200", earn._sum.teacherAmountMinor === R(2800) && earn._sum.platformAmountMinor === R(1200), earn._sum);

  await completeBookingWithLedger(bookings[0].id, mentorU.id);
  await prisma.$transaction((tx) => syncBookingConsumption(tx, bookings[0].id, DEFAULT_BILLING_POLICY, null));
  w = await loadWalletSummary(student.id);
  check("completing twice never double-deducts", w.available === 12, w.available);
  check("no duplicate earning", (await prisma.teacherEarning.count({ where: { bookingId: bookings[0].id } })) === 1);

  // Cancelled / rescheduled classes don't deduct.
  await prisma.booking.update({ where: { id: bookings[8].id }, data: { status: "CANCELLED" } });
  await prisma.$transaction((tx) => syncBookingConsumption(tx, bookings[8].id, DEFAULT_BILLING_POLICY, null));
  check("cancelled class deducts nothing", (await loadWalletSummary(student.id)).available === 12);

  // No-show under NO_DEDUCT: credit and earning reversed with compensating rows.
  await prisma.booking.update({ where: { id: bookings[7].id }, data: { status: "NO_SHOW" } });
  await prisma.$transaction((tx) => syncBookingConsumption(tx, bookings[7].id, { ...DEFAULT_BILLING_POLICY, noShowPolicy: "NO_DEDUCT" }, null));
  w = await loadWalletSummary(student.id);
  check("no-show (no-deduct policy) returns the credit", w.available === 13, w.available);
  const b7 = await prisma.teacherEarning.aggregate({ where: { bookingId: bookings[7].id }, _sum: { teacherAmountMinor: true } });
  check("…and reverses the teacher earning", b7._sum.teacherAmountMinor === 0, b7._sum);
  await rejects("ledger rows are immutable at the database", () => prisma.walletTransaction.updateMany({ where: { studentId: student.id }, data: { credits: 99 } }), /immutable/i);

  // --- Revenue share versioning -------------------------------------------
  await addRevenueShare(admin.id, { mentorId: mentor.id, teacherShareBps: 8000, effectiveFrom: new Date(), reason: "e2e contract" });
  await rejects("backdated share change refused", () => addRevenueShare(admin.id, { mentorId: mentor.id, teacherShareBps: 5000, effectiveFrom: new Date(Date.now() - 86_400_000), reason: "x" }), /from now/i);
  const nb = await prisma.booking.create({ data: { studentId: student.id, mentorId: mentor.id, subjectId: subject.id, scheduledAt: past(20), status: "CONFIRMED", studentPackageId: lotId } });
  await completeBookingWithLedger(nb.id, mentorU.id);
  const e80 = await prisma.teacherEarning.findFirstOrThrow({ where: { bookingId: nb.id } });
  check("new share applies to new classes only", e80.teacherShareBps === 8000 && e80.teacherAmountMinor === R(400), e80);
  const old = await prisma.teacherEarning.findFirstOrThrow({ where: { bookingId: bookings[1].id } });
  check("historical earnings keep the old share", old.teacherShareBps === 7000);

  // --- Admin adjustment idempotency -----------------------------------------
  const before = (await loadWalletSummary(student.id)).available;
  const requestId = randomUUID();
  await adminAdjustCredits(DEFAULT_BILLING_POLICY, { studentId: student.id, lotId, credits: 2, reason: "Goodwill credit", actorId: admin.id, requestId });
  await adminAdjustCredits(DEFAULT_BILLING_POLICY, { studentId: student.id, lotId, credits: 2, reason: "Goodwill credit", actorId: admin.id, requestId });
  check("double-submitted adjustment applies once", (await loadWalletSummary(student.id)).available === before + 2);
  await rejects("adjustment requires a reason", () => adminAdjustCredits(DEFAULT_BILLING_POLICY, { studentId: student.id, lotId, credits: 1, reason: " ", actorId: admin.id, requestId: randomUUID() }), /reason/i);

  // --- Refund with credit reversal -----------------------------------------
  const preRefund = (await loadWalletSummary(student.id)).available;
  await initiateRefund({ actorId: admin.id, paymentId: pRow.id, amountMinor: R(3000), creditsToReverse: 6, reason: "Partial withdrawal" });
  const afterRefund = await prisma.payment.findUniqueOrThrow({ where: { id: pRow.id } });
  check("partial refund → PARTIALLY_REFUNDED", afterRefund.status === "PARTIALLY_REFUNDED" && afterRefund.refundedMinor === R(3000), afterRefund.status);
  check("refund reversed 6 unused credits", (await loadWalletSummary(student.id)).available === preRefund - 6);
  await rejects("cannot refund more than was paid", () => initiateRefund({ actorId: admin.id, paymentId: pRow.id, amountMinor: R(8000), creditsToReverse: 0, reason: "Too much" }), /at most/i);
  rz.refundFails = true;
  const preFail = (await loadWalletSummary(student.id)).available;
  await rejects("gateway refund failure surfaces", () => initiateRefund({ actorId: admin.id, paymentId: pRow.id, amountMinor: R(500), creditsToReverse: 1, reason: "Declined case" }));
  rz.refundFails = false;
  check("failed refund reinstates its credits", (await loadWalletSummary(student.id)).available === preFail);
  const earningsUnchanged = await prisma.teacherEarning.aggregate({ where: { mentorId: mentor.id, kind: "CLASS_EARNING" }, _sum: { teacherAmountMinor: true } });
  check("refund leaves delivered-class earnings intact", (earningsUnchanged._sum.teacherAmountMinor ?? 0) > 0);

  // --- Reminders: thresholds + dedupe ---------------------------------------
  const lowStudentU = await mkUser("STUDENT", "Ravi");
  const low = await prisma.studentProfile.create({ data: { userId: lowStudentU.id, grade: "Class 6" } });
  await prisma.parentChildLink.create({ data: { parentId: parent.id, studentId: low.id, status: "APPROVED" } });
  const lowOrder = await createCheckoutOrder(parentU, { studentId: low.id, planId: weekly.id });
  const lp = payOrder(lowOrder.orderId);
  await verifyCheckoutPayment(parentU, { orderId: lowOrder.orderId, providerPaymentId: lp.paymentId, signature: lp.signature });
  const r1 = await runFeeReminders(DEFAULT_BILLING_POLICY);
  const sent1 = await prisma.feeReminder.count({ where: { studentId: low.id } });
  const r2 = await runFeeReminders(DEFAULT_BILLING_POLICY);
  const sent2 = await prisma.feeReminder.count({ where: { studentId: low.id } });
  check("2-credit reminder generated (parent + student channels)", sent1 >= 2, { r1, sent1 });
  check("re-running reminders sends nothing twice", sent2 === sent1 && r2.skipped >= sent1, { r2, sent2 });
  const emailRow = await prisma.feeReminder.findFirst({ where: { studentId: low.id, channel: "EMAIL" } });
  check("email without a provider is FAILED (retryable), not silently 'sent'", emailRow?.status === "FAILED", emailRow?.status);

  // --- Expiry + extension ---------------------------------------------------
  const lowLot = await prisma.studentPackage.findFirstOrThrow({ where: { studentId: low.id, status: "ACTIVE" } });
  await prisma.studentPackage.update({ where: { id: lowLot.id }, data: { validUntil: new Date(Date.now() - 86_400_000) } });
  await expireLapsedLots();
  check("expiry removes unused credits", (await loadWalletSummary(low.id)).available === 0);
  check("…and marks the package EXPIRED", (await prisma.studentPackage.findUniqueOrThrow({ where: { id: lowLot.id } })).status === "EXPIRED");
  await expireLapsedLots();
  check("expiry is idempotent", (await prisma.walletTransaction.count({ where: { studentPackageId: lowLot.id, type: "CREDIT_EXPIRY" } })) === 1);
  await extendLotValidity({ lotId: lowLot.id, newValidUntil: new Date(Date.now() + 7 * 86_400_000), reason: "Family travel extension", actorId: admin.id });
  check("extension reinstates expired credits", (await loadWalletSummary(low.id)).available === 2);

  // --- Lost webhook + closed browser: status sync activates -----------------
  const lostOrder = await createCheckoutOrder(parentU, { studentId: low.id, planId: monthly.id });
  payOrder(lostOrder.orderId, { status: "authorized" });
  await prisma.payment.updateMany({ where: { providerOrderId: lostOrder.orderId }, data: { createdAt: new Date(Date.now() - 20 * 60_000) } });
  const sync = await syncPendingPayments();
  const lostPay = await prisma.payment.findFirstOrThrow({ where: { providerOrderId: lostOrder.orderId } });
  check("status sync captures + activates a payment nobody verified", lostPay.status === "PAID", { sync, status: lostPay.status });

  // --- Jobs: duplicate execution prevention ---------------------------------
  let runs = 0;
  await runJob("billing.e2e", "w1", async () => ++runs);
  await runJob("billing.e2e", "w1", async () => ++runs);
  check("a job runs once per window", runs === 1, runs);

  // --- Reconciliation --------------------------------------------------------
  const clean = await runReconciliation(DEFAULT_BILLING_POLICY, admin.id);
  const critical = await prisma.reconciliationIssue.findMany({ where: { status: "OPEN", severity: "CRITICAL" } });
  check("consistent books → no critical issues", critical.length === 0, critical.map((c) => `${c.check}: ${c.message}`));
  const rogue = await prisma.booking.create({ data: { studentId: student.id, mentorId: mentor.id, subjectId: subject.id, scheduledAt: past(25), status: "COMPLETED", completedAt: new Date(), studentPackageId: lotId } });
  await runReconciliation(DEFAULT_BILLING_POLICY, admin.id);
  check("detects a completed class with no deduction", (await prisma.reconciliationIssue.count({ where: { resourceId: rogue.id, check: "COMPLETED_WITHOUT_DEDUCTION", status: "OPEN" } })) === 1);
  await prisma.$transaction((tx) => syncBookingConsumption(tx, rogue.id, DEFAULT_BILLING_POLICY, null));
  await runReconciliation(DEFAULT_BILLING_POLICY, admin.id);
  check("issue auto-resolves once fixed", (await prisma.reconciliationIssue.findFirstOrThrow({ where: { resourceId: rogue.id } })).status === "RESOLVED");
  check("reconciliation summary recorded", typeof clean.total === "number");

  console.log(`\n${passed} passed, ${failures.length} failed`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  await prisma.$disconnect();
  process.exit(failures.length ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
