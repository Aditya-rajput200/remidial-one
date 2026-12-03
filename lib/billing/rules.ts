/**
 * Pure billing rules: calendar maths in Asia/Kolkata, reminder selection and
 * dedupe keys, and whether a class consumes a credit. No I/O — unit tested in
 * lib/billing/__tests__.
 */
import type { BillingPolicy, BillingCycle } from "./policy";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" of an instant, in India Standard Time. */
export function istDateKey(at: Date): string {
  return new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Whole IST calendar days from `from` to `to` (negative when `to` is earlier). */
export function istDaysBetween(from: Date, to: Date): number {
  const a = Date.parse(`${istDateKey(from)}T00:00:00Z`);
  const b = Date.parse(`${istDateKey(to)}T00:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

/** End of a period that starts at `start` and lasts `days` days (exclusive end instant). */
export function addDays(start: Date, days: number): Date {
  return new Date(start.getTime() + days * DAY_MS);
}

// ---------------------------------------------------------------------------
// Credit consumption
// ---------------------------------------------------------------------------

export type ConsumptionDecision = {
  /** Should this booking hold one consumed credit right now? */
  consume: boolean;
  /** Should the teacher be credited for it? */
  teacherPaid: boolean;
  type: "CLASS_COMPLETED" | "CLASS_NO_SHOW" | null;
};

/**
 * Scheduled, rescheduled and cancelled classes never consume. A completed
 * class always does. A no-show follows the admin's policy.
 */
export function decideConsumption(status: string, policy: Pick<BillingPolicy, "noShowPolicy" | "noShowTeacherPaid">): ConsumptionDecision {
  if (status === "COMPLETED") return { consume: true, teacherPaid: true, type: "CLASS_COMPLETED" };
  if (status === "NO_SHOW" && policy.noShowPolicy === "DEDUCT") {
    return { consume: true, teacherPaid: policy.noShowTeacherPaid, type: "CLASS_NO_SHOW" };
  }
  return { consume: false, teacherPaid: false, type: null };
}

/**
 * Lot to draw a credit from: soonest-expiring first (documented allocation
 * rule — spend the entitlement most at risk of lapsing), subject-scoped before
 * unrestricted, then oldest. Lots without balance, inactive or already expired
 * at the class time are skipped.
 */
export type LotCandidate = {
  id: string;
  status: string;
  balance: number;
  validUntil: Date | null;
  subjectIds: string[];
  createdAt: Date;
};

export function pickLot(lots: LotCandidate[], args: { subjectId: string; at: Date; preferredLotId?: string | null }): LotCandidate | null {
  const usable = lots.filter(
    (l) =>
      ["ACTIVE", "EXHAUSTED"].includes(l.status) &&
      l.balance > 0 &&
      (!l.validUntil || l.validUntil.getTime() >= args.at.getTime()) &&
      (l.subjectIds.length === 0 || l.subjectIds.includes(args.subjectId)),
  );
  const preferred = usable.find((l) => l.id === args.preferredLotId);
  if (preferred) return preferred;
  return (
    usable.sort((a, b) => {
      const ae = a.validUntil?.getTime() ?? Infinity;
      const be = b.validUntil?.getTime() ?? Infinity;
      if (ae !== be) return ae - be;
      const as = a.subjectIds.length === 0 ? 1 : 0;
      const bs = b.subjectIds.length === 0 ? 1 : 0;
      if (as !== bs) return as - bs;
      return a.createdAt.getTime() - b.createdAt.getTime();
    })[0] ?? null
  );
}

// ---------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------

export type ReminderPlan = { kind: string; dedupeKey: string; priority: "normal" | "high" };

/**
 * Low-credit reminder for a student's wallet. Fires once per threshold per
 * newest lot: buying a new package starts a fresh set of reminders, and a
 * balance that hovers at 2 never re-sends the "2 left" message.
 */
export function lowCreditReminder(args: {
  studentId: string;
  newestLotId: string;
  available: number;
  thresholds: number[];
}): ReminderPlan | null {
  if (!args.thresholds.includes(args.available)) return null;
  const kind = args.available === 0 ? "PACKAGE_EXHAUSTED" : args.available === 1 ? "LOW_CREDIT_URGENT" : "LOW_CREDIT";
  return {
    kind,
    dedupeKey: `low:${args.studentId}:${args.newestLotId}:${args.available}`,
    priority: args.available <= 1 ? "high" : "normal",
  };
}

/**
 * Renewal reminder for a weekly/monthly period ending at `periodEnd`. Before
 * and on the due day per the configured offsets; afterwards, every N days up
 * to a maximum, until the renewal is paid (caller checks that).
 */
export function renewalReminder(args: {
  lotId: string;
  cycle: BillingCycle;
  periodEnd: Date;
  now: Date;
  policy: BillingPolicy["reminders"];
}): ReminderPlan | null {
  if (args.cycle !== "WEEKLY" && args.cycle !== "MONTHLY") return null;
  const daysLeft = istDaysBetween(args.now, args.periodEnd);
  const offsets = args.policy.renewalDaysBefore[args.cycle];
  if (daysLeft >= 0) {
    if (!offsets.includes(daysLeft)) return null;
    return {
      kind: daysLeft === 0 ? "RENEWAL_DUE_TODAY" : "RENEWAL_UPCOMING",
      dedupeKey: `renew:${args.lotId}:d${daysLeft}`,
      priority: daysLeft === 0 ? "high" : "normal",
    };
  }
  const overdueDays = -daysLeft;
  if (overdueDays % args.policy.overdueEveryDays !== 0) return null;
  const n = overdueDays / args.policy.overdueEveryDays;
  if (n > args.policy.maxOverdueReminders) return null;
  return { kind: "RENEWAL_OVERDUE", dedupeKey: `renew:${args.lotId}:overdue${n}`, priority: "high" };
}

/** Payment-due reminder for a package a counsellor sent for payment. */
export function paymentDueReminder(args: {
  lotId: string;
  dueDate: Date;
  now: Date;
  policy: BillingPolicy["reminders"];
}): ReminderPlan | null {
  const daysLeft = istDaysBetween(args.now, args.dueDate);
  if (daysLeft >= 0) {
    if (!args.policy.dueDaysBefore.includes(daysLeft)) return null;
    return { kind: daysLeft === 0 ? "PAYMENT_DUE_TODAY" : "PAYMENT_DUE_SOON", dedupeKey: `due:${args.lotId}:d${daysLeft}`, priority: daysLeft === 0 ? "high" : "normal" };
  }
  const overdueDays = -daysLeft;
  if (overdueDays % args.policy.overdueEveryDays !== 0) return null;
  const n = overdueDays / args.policy.overdueEveryDays;
  if (n > args.policy.maxOverdueReminders) return null;
  return { kind: "PAYMENT_OVERDUE", dedupeKey: `due:${args.lotId}:overdue${n}`, priority: "high" };
}

/** The channel-specific key actually stored (one row per channel per recipient). */
export function channelKey(planKey: string, channel: "EMAIL" | "IN_APP", recipientUserId: string): string {
  return `${planKey}:${channel}:${recipientUserId}`;
}

// ---------------------------------------------------------------------------
// Razorpay status mapping
// ---------------------------------------------------------------------------

export type InternalPaymentStatus =
  | "CREATED"
  | "PENDING"
  | "AUTHORIZED"
  | "PAID"
  | "FAILED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED"
  | "CANCELLED"
  | "EXPIRED";

/** Statuses after which nothing may move a payment back to an earlier state. */
const TERMINAL_RANK: Record<InternalPaymentStatus, number> = {
  CREATED: 0,
  PENDING: 1,
  AUTHORIZED: 2,
  FAILED: 2,
  EXPIRED: 2,
  CANCELLED: 2,
  PAID: 3,
  PARTIALLY_REFUNDED: 4,
  REFUNDED: 5,
};

/**
 * Out-of-order webhooks: a late "failed" must never undo "paid", and a late
 * "captured" must be allowed to supersede an earlier "failed" (Razorpay can
 * retry the same order). Returns whether `next` may replace `current`.
 */
export function canTransition(current: InternalPaymentStatus, next: InternalPaymentStatus): boolean {
  if (current === next) return false;
  if (next === "PAID") return TERMINAL_RANK[current] < TERMINAL_RANK.PAID;
  if (next === "PARTIALLY_REFUNDED" || next === "REFUNDED") return TERMINAL_RANK[current] >= TERMINAL_RANK.PAID && TERMINAL_RANK[next] >= TERMINAL_RANK[current];
  // FAILED / EXPIRED / CANCELLED / AUTHORIZED / PENDING only from unpaid states.
  return TERMINAL_RANK[current] < TERMINAL_RANK.PAID && TERMINAL_RANK[next] >= TERMINAL_RANK[current];
}
