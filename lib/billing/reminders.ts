import "server-only";
import { prisma } from "@/lib/db/prisma";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import { notificationEmail } from "@/lib/email/templates";
import type { NotificationType } from "@/lib/generated/prisma/enums";
import { formatInr } from "@/lib/billing/money";
import type { BillingPolicy } from "@/lib/billing/policy";
import { channelKey, lowCreditReminder, paymentDueReminder, renewalReminder, type ReminderPlan } from "@/lib/billing/rules";

/**
 * Automated fee reminders (brief §15). Each (event, channel, recipient) has a
 * unique dedupe key in FeeReminder; the row is inserted BEFORE sending, so a
 * concurrent or repeated run can never send the same reminder twice. Failed
 * sends are retried by retryFailedReminders up to policy.maxSendAttempts.
 *
 * Channels: email and in-app. WhatsApp is not sent — no provider is
 * connected — and the admin toggle says so rather than pretending.
 */

type Recipient = { userId: string; email: string; name: string; isParent: boolean };

type ReminderContext = {
  studentId: string;
  studentName: string;
  lotId: string | null;
  recipients: Recipient[];
};

async function recipientsFor(studentId: string): Promise<ReminderContext | null> {
  const s = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      user: { select: { id: true, name: true, email: true } },
      parentLinks: { where: { status: "APPROVED" }, select: { parent: { select: { user: { select: { id: true, name: true, email: true } } } } } },
    },
  });
  if (!s) return null;
  const parents = s.parentLinks.map((l) => ({ userId: l.parent.user.id, email: l.parent.user.email, name: l.parent.user.name, isParent: true }));
  return {
    studentId: s.id,
    studentName: s.user.name,
    lotId: null,
    recipients: [...parents, { userId: s.user.id, email: s.user.email, name: s.user.name, isParent: false }],
  };
}

type Message = { title: string; body: string; link: (isParent: boolean) => string; notificationType: NotificationType };

function lowCreditMessage(plan: ReminderPlan, studentName: string, available: number): Message {
  const title =
    available === 0
      ? `${studentName}'s classes are used up`
      : available === 1
        ? `Only 1 class left for ${studentName}`
        : `${available} classes left for ${studentName}`;
  return {
    title,
    body:
      available === 0
        ? "Renew now so classes continue without a break."
        : `Renew ${available === 1 ? "today" : "soon"} so there's no gap between classes.`,
    link: (isParent) => (isParent ? "/parent/payments" : "/student/fees"),
    notificationType: available <= 1 ? "PACKAGE_LOW_BALANCE" : "PACKAGE_LOW_BALANCE",
  };
}

async function deliver(plan: ReminderPlan, ctx: ReminderContext, msg: Message, policy: BillingPolicy): Promise<{ sent: number; skipped: number; failed: number }> {
  const out = { sent: 0, skipped: 0, failed: 0 };
  for (const r of ctx.recipients) {
    const channels: ("EMAIL" | "IN_APP")[] = [];
    if (policy.reminders.inApp) channels.push("IN_APP");
    // Fee emails go to parents (the payers); students get the in-app copy.
    if (policy.reminders.email && r.isParent) channels.push("EMAIL");
    for (const channel of channels) {
      const key = channelKey(plan.dedupeKey, channel, r.userId);
      let rowId: string;
      try {
        const row = await prisma.feeReminder.create({
          data: { dedupeKey: key, kind: plan.kind, channel, studentId: ctx.studentId, studentPackageId: ctx.lotId, recipientUserId: r.userId, subject: msg.title, attempts: 1 },
          select: { id: true },
        });
        rowId = row.id;
      } catch {
        out.skipped += 1; // already sent (or being sent) for this event
        continue;
      }
      const ok = await sendOne(channel, r, msg);
      await prisma.feeReminder.update({
        where: { id: rowId },
        data: ok.ok ? { status: "SENT", sentAt: new Date(), lastError: null } : { status: "FAILED", lastError: ok.error },
      });
      if (ok.ok) out.sent += 1;
      else out.failed += 1;
    }
  }
  return out;
}

async function sendOne(channel: "EMAIL" | "IN_APP", r: Recipient, msg: Message): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    if (channel === "IN_APP") {
      await prisma.notification.create({ data: { userId: r.userId, type: msg.notificationType, title: msg.title, body: msg.body, linkUrl: msg.link(r.isParent) } });
      return { ok: true };
    }
    const mail = notificationEmail({ name: r.name, title: msg.title, body: msg.body, actionUrl: appUrl(msg.link(r.isParent)) });
    const res = await sendEmail({ to: r.email, subject: mail.subject, html: mail.html });
    return res.ok ? { ok: true } : { ok: false, error: res.reason };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 300) : "send failed" };
  }
}

/** Ledger balances per student (authoritative, not the cache). */
async function ledgerAvailable(studentIds: string[]): Promise<Map<string, number>> {
  if (studentIds.length === 0) return new Map();
  const sums = await prisma.walletTransaction.groupBy({ by: ["studentId"], where: { studentId: { in: studentIds } }, _sum: { credits: true } });
  return new Map(sums.map((s) => [s.studentId, s._sum.credits ?? 0]));
}

export async function runFeeReminders(policy: BillingPolicy, now = new Date()) {
  const totals = { lowCredit: 0, renewal: 0, paymentDue: 0, sent: 0, skipped: 0, failed: 0 };
  if (!policy.reminders.email && !policy.reminders.inApp) return { ...totals, disabled: true };
  const add = (r: { sent: number; skipped: number; failed: number }) => {
    totals.sent += r.sent;
    totals.skipped += r.skipped;
    totals.failed += r.failed;
  };

  // --- A. Low credits ------------------------------------------------------
  const maxThreshold = Math.max(-1, ...policy.reminders.lowCreditThresholds);
  if (maxThreshold >= 0) {
    const wallets = await prisma.classWallet.findMany({ where: { available: { lte: maxThreshold }, status: "ACTIVE" }, select: { studentId: true }, take: 2000 });
    const exact = await ledgerAvailable(wallets.map((w) => w.studentId));
    for (const w of wallets) {
      const available = exact.get(w.studentId) ?? 0;
      const newest = await prisma.studentPackage.findFirst({
        where: { studentId: w.studentId, activatedAt: { not: null } },
        orderBy: { activatedAt: "desc" },
        select: { id: true, status: true, renewedBy: { select: { status: true } } },
      });
      if (!newest || newest.status === "CANCELLED") continue;
      // A renewal already paid → no nagging.
      if (newest.renewedBy && ["ACTIVE", "EXHAUSTED"].includes(newest.renewedBy.status)) continue;
      const plan = lowCreditReminder({ studentId: w.studentId, newestLotId: newest.id, available, thresholds: policy.reminders.lowCreditThresholds });
      if (!plan) continue;
      const ctx = await recipientsFor(w.studentId);
      if (!ctx) continue;
      ctx.lotId = newest.id;
      totals.lowCredit += 1;
      add(await deliver(plan, ctx, lowCreditMessage(plan, ctx.studentName, available), policy));
    }
  }

  // --- B/C. Weekly & monthly renewals --------------------------------------
  const periodic = await prisma.studentPackage.findMany({
    where: {
      billingCycle: { in: ["WEEKLY", "MONTHLY"] },
      status: { in: ["ACTIVE", "EXHAUSTED", "EXPIRED"] },
      validUntil: { gte: new Date(now.getTime() - 40 * 86_400_000), lte: new Date(now.getTime() + 8 * 86_400_000) },
    },
    select: { id: true, studentId: true, name: true, billingCycle: true, validUntil: true, priceMinor: true, renewedBy: { select: { status: true } } },
    take: 2000,
  });
  for (const lot of periodic) {
    if (lot.renewedBy && ["ACTIVE", "EXHAUSTED"].includes(lot.renewedBy.status)) continue;
    const plan = renewalReminder({ lotId: lot.id, cycle: lot.billingCycle!, periodEnd: lot.validUntil!, now, policy: policy.reminders });
    if (!plan) continue;
    const ctx = await recipientsFor(lot.studentId);
    if (!ctx) continue;
    ctx.lotId = lot.id;
    totals.renewal += 1;
    const cycle = lot.billingCycle === "WEEKLY" ? "weekly" : "monthly";
    const when = lot.validUntil!.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
    add(
      await deliver(
        plan,
        ctx,
        {
          title:
            plan.kind === "RENEWAL_OVERDUE"
              ? `${ctx.studentName}'s ${cycle} plan is overdue for renewal`
              : plan.kind === "RENEWAL_DUE_TODAY"
                ? `${ctx.studentName}'s ${cycle} plan renews today`
                : `${ctx.studentName}'s ${cycle} plan renews on ${when}`,
          body: `${lot.name} · ${formatInr(lot.priceMinor)}. Renew from your dashboard to keep the same schedule.`,
          link: (isParent) => (isParent ? "/parent/payments" : "/student/fees"),
          notificationType: "PACKAGE_EXPIRING",
        },
        policy,
      ),
    );
  }

  // --- D. Payment requests a counsellor sent -------------------------------
  const due = await prisma.studentPackage.findMany({
    where: {
      status: "AWAITING_PAYMENT",
      paymentDueDate: { gte: new Date(now.getTime() - 40 * 86_400_000), lte: new Date(now.getTime() + 3 * 86_400_000) },
      payments: { some: { status: { in: ["CREATED", "PENDING"] }, providerLinkUrl: { not: null } } },
    },
    select: { id: true, studentId: true, name: true, priceMinor: true, paymentDueDate: true },
    take: 2000,
  });
  for (const lot of due) {
    const plan = paymentDueReminder({ lotId: lot.id, dueDate: lot.paymentDueDate!, now, policy: policy.reminders });
    if (!plan) continue;
    const ctx = await recipientsFor(lot.studentId);
    if (!ctx) continue;
    ctx.lotId = lot.id;
    totals.paymentDue += 1;
    add(
      await deliver(
        plan,
        ctx,
        {
          title: plan.kind === "PAYMENT_OVERDUE" ? `Payment overdue: ${lot.name}` : plan.kind === "PAYMENT_DUE_TODAY" ? `Payment due today: ${lot.name}` : `Payment due tomorrow: ${lot.name}`,
          body: `${formatInr(lot.priceMinor)} for ${ctx.studentName}. Pay securely from your dashboard.`,
          link: (isParent) => (isParent ? "/parent/payments" : "/student/fees"),
          notificationType: "PAYMENT_REQUESTED",
        },
        policy,
      ),
    );
  }

  return totals;
}

/** Re-sends reminders whose delivery failed, with a back-off of 30 minutes. */
export async function retryFailedReminders(policy: BillingPolicy) {
  const rows = await prisma.feeReminder.findMany({
    where: { status: "FAILED", attempts: { lt: policy.reminders.maxSendAttempts }, updatedAt: { lt: new Date(Date.now() - 30 * 60 * 1000) } },
    take: 200,
  });
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const claimed = await prisma.feeReminder.updateMany({ where: { id: row.id, status: "FAILED", attempts: row.attempts }, data: { status: "PENDING", attempts: { increment: 1 } } });
    if (claimed.count === 0) continue;
    const user = await prisma.user.findUnique({ where: { id: row.recipientUserId }, select: { id: true, email: true, name: true, role: true } });
    if (!user) {
      await prisma.feeReminder.update({ where: { id: row.id }, data: { status: "SKIPPED", lastError: "Recipient no longer exists" } });
      continue;
    }
    const isParent = user.role === "PARENT";
    const res = await sendOne(row.channel as "EMAIL" | "IN_APP", { userId: user.id, email: user.email, name: user.name, isParent }, {
      title: row.subject ?? "Fee reminder",
      body: "Open your dashboard for the details.",
      link: (p) => (p ? "/parent/payments" : "/student/fees"),
      notificationType: "PAYMENT_REQUESTED",
    });
    await prisma.feeReminder.update({ where: { id: row.id }, data: res.ok ? { status: "SENT", sentAt: new Date(), lastError: null } : { status: "FAILED", lastError: res.error } });
    if (res.ok) sent += 1;
    else failed += 1;
  }
  return { retried: rows.length, sent, failed };
}

/** Admin "send test": goes to the admin only, never to a family, and isn't deduplicated. */
export async function sendTestReminder(admin: { id: string; email: string; name: string }) {
  const mail = notificationEmail({
    name: admin.name,
    title: "Test: 2 classes left for <student>",
    body: "This is how a low-credit fee reminder looks. No family received this message.",
    actionUrl: appUrl("/parent/payments"),
  });
  const res = await sendEmail({ to: admin.email, subject: `[Test] ${mail.subject}`, html: mail.html });
  return res;
}
