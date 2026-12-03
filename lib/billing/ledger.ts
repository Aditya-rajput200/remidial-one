import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { WalletTransactionType } from "@/lib/generated/prisma/enums";
import { allocatedRevenueForClass, splitRevenue } from "@/lib/billing/money";
import { decideConsumption, pickLot, type LotCandidate } from "@/lib/billing/rules";
import type { BillingPolicy } from "@/lib/billing/policy";
import { BillingStateError, BillingValidationError } from "@/lib/billing/errors";

/**
 * The class-credit ledger and teacher-earning recognition.
 *
 * Rules (docs/fee-payment-system.md §3):
 *  - WalletTransaction is append-only (DB trigger enforces it). Corrections are
 *    compensating rows, never edits.
 *  - Every effect has a unique idempotencyKey, so a retried request, a double
 *    click or a replayed webhook cannot apply twice.
 *  - All work for one student runs under a row lock on their ClassWallet
 *    (SELECT … FOR UPDATE), which serialises concurrent completions and makes
 *    balanceBefore/After exact.
 *  - A teacher earning is written in the SAME transaction as the credit
 *    deduction it comes from, so the two can never disagree.
 */

export type Tx = Prisma.TransactionClient;

const CONSUMPTION_TYPES: WalletTransactionType[] = ["CLASS_COMPLETED", "CLASS_NO_SHOW"];

type WalletRow = { id: string; studentId: string; available: number };

/** Gets (creating if needed) and row-locks the student's wallet. */
export async function lockWallet(tx: Tx, studentId: string): Promise<WalletRow> {
  await tx.$executeRaw`
    INSERT INTO "ClassWallet" ("id", "studentId", "updatedAt")
    VALUES (${randomUUID()}, ${studentId}, now())
    ON CONFLICT ("studentId") DO NOTHING`;
  const rows = await tx.$queryRaw<WalletRow[]>`
    SELECT "id", "studentId", "available" FROM "ClassWallet" WHERE "studentId" = ${studentId} FOR UPDATE`;
  if (!rows[0]) throw new Error("Wallet row vanished under lock");
  return rows[0];
}

async function lotBalance(tx: Tx, lotId: string): Promise<number> {
  const agg = await tx.walletTransaction.aggregate({ where: { studentPackageId: lotId }, _sum: { credits: true } });
  return agg._sum.credits ?? 0;
}

export type PostInput = {
  lotId: string;
  type: WalletTransactionType;
  credits: number;
  idempotencyKey: string;
  referenceType?: string;
  referenceId?: string;
  reason?: string;
  actorId?: string | null;
  /** Debits normally refuse to take a lot below zero. */
  allowNegativeLot?: boolean;
};

export type PostResult = { applied: boolean; id: string; lotBalanceAfter: number; balanceAfter: number };

/**
 * Posts one ledger row against a locked wallet and updates the wallet cache.
 * Returns applied=false (and the existing row) when the key was already used.
 */
export async function postWalletTransaction(tx: Tx, wallet: WalletRow, input: PostInput): Promise<PostResult> {
  if (!Number.isInteger(input.credits) || input.credits === 0) throw new BillingValidationError("Credit change must be a non-zero whole number.");

  const existing = await tx.walletTransaction.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: { id: true, lotBalanceAfter: true, balanceAfter: true },
  });
  if (existing) return { applied: false, ...existing };

  const before = await lotBalance(tx, input.lotId);
  const lotAfter = before + input.credits;
  if (lotAfter < 0 && !input.allowNegativeLot) {
    throw new BillingStateError(`Not enough credits on this package (has ${before}, needs ${-input.credits}).`);
  }
  const balanceBefore = wallet.available;
  const balanceAfter = balanceBefore + input.credits;

  const row = await tx.walletTransaction.create({
    data: {
      walletId: wallet.id,
      studentId: wallet.studentId,
      studentPackageId: input.lotId,
      type: input.type,
      credits: input.credits,
      balanceBefore,
      balanceAfter,
      lotBalanceAfter: lotAfter,
      referenceType: input.referenceType ?? null,
      referenceId: input.referenceId ?? null,
      idempotencyKey: input.idempotencyKey,
      reason: input.reason ?? null,
      createdById: input.actorId ?? null,
    },
    select: { id: true },
  });

  const counters: Prisma.ClassWalletUpdateInput = { available: balanceAfter, lastTransactionAt: new Date() };
  if (input.type === "PACKAGE_PURCHASE") counters.creditsPurchased = { increment: input.credits };
  else if (CONSUMPTION_TYPES.includes(input.type) || (input.type === "CREDIT_REVERSAL" && input.referenceType === "Booking")) {
    counters.creditsConsumed = { increment: -input.credits };
  } else if (input.type === "CREDIT_EXPIRY" || (input.type === "CREDIT_REVERSAL" && input.referenceType === "Expiry")) {
    counters.creditsExpired = { increment: -input.credits };
  } else counters.creditsAdjusted = { increment: input.credits };
  await tx.classWallet.update({ where: { id: wallet.id }, data: counters });
  wallet.available = balanceAfter;

  return { applied: true, id: row.id, lotBalanceAfter: lotAfter, balanceAfter };
}

// ---------------------------------------------------------------------------
// Lots
// ---------------------------------------------------------------------------

/** Teaching revenue of a lot: what was paid for it, less tax. 0 until paid. */
export function lotRevenueMinor(lot: { priceMinor: number; taxMinor: number; activatedAt: Date | null }): number {
  if (!lot.activatedAt) return 0;
  return Math.max(0, lot.priceMinor - lot.taxMinor);
}

/**
 * Opens the ledger of a lot that was paid before the ledger existed. Posts
 * its purchase, then one consumption per class already completed (or
 * no-showed, per policy) against it — WITHOUT teacher earnings, because those
 * classes may already have been paid outside the system. Idempotent.
 */
export async function openLegacyLot(tx: Tx, wallet: WalletRow, lotId: string, policy: BillingPolicy, actorId: string | null): Promise<boolean> {
  const opened = await tx.walletTransaction.findUnique({ where: { idempotencyKey: `purchase:${lotId}` }, select: { id: true } });
  if (opened) return false;
  const lot = await tx.studentPackage.findUnique({
    where: { id: lotId },
    select: { id: true, status: true, classesPurchased: true, activatedAt: true, studentId: true },
  });
  if (!lot || !lot.activatedAt || lot.studentId !== wallet.studentId) return false;

  await postWalletTransaction(tx, wallet, {
    lotId,
    type: "PACKAGE_PURCHASE",
    credits: lot.classesPurchased,
    idempotencyKey: `purchase:${lotId}`,
    referenceType: "StudentPackage",
    referenceId: lotId,
    reason: "Opening balance for a package paid before the credit ledger existed",
    actorId,
  });

  const consumed = await tx.booking.findMany({
    where: { studentPackageId: lotId, status: { in: ["COMPLETED", "NO_SHOW"] } },
    select: { id: true, status: true },
    orderBy: [{ completedAt: "asc" }, { scheduledAt: "asc" }],
  });
  for (const b of consumed) {
    const decision = decideConsumption(b.status, policy);
    if (!decision.consume || !decision.type) continue;
    await postWalletTransaction(tx, wallet, {
      lotId,
      type: decision.type,
      credits: -1,
      idempotencyKey: `booking:${b.id}:consume:0`,
      referenceType: "Booking",
      referenceId: b.id,
      reason: "Historical class (legacy backfill, no teacher earning)",
      actorId,
      allowNegativeLot: true,
    });
  }
  return true;
}

async function loadLotCandidates(tx: Tx, studentId: string): Promise<(LotCandidate & { priceMinor: number; taxMinor: number; activatedAt: Date | null; classesPurchased: number })[]> {
  const lots = await tx.studentPackage.findMany({
    where: { studentId, status: { in: ["ACTIVE", "EXHAUSTED", "EXPIRED"] } },
    select: {
      id: true,
      status: true,
      validUntil: true,
      createdAt: true,
      priceMinor: true,
      taxMinor: true,
      activatedAt: true,
      classesPurchased: true,
      subjects: { select: { id: true } },
    },
  });
  const sums = await tx.walletTransaction.groupBy({
    by: ["studentPackageId"],
    where: { studentPackageId: { in: lots.map((l) => l.id) } },
    _sum: { credits: true },
  });
  const bal = new Map(sums.map((s) => [s.studentPackageId, s._sum.credits ?? 0]));
  return lots.map((l) => ({
    id: l.id,
    status: l.status,
    balance: bal.get(l.id) ?? 0,
    validUntil: l.validUntil,
    subjectIds: l.subjects.map((s) => s.id),
    createdAt: l.createdAt,
    priceMinor: l.priceMinor,
    taxMinor: l.taxMinor,
    activatedAt: l.activatedAt,
    classesPurchased: l.classesPurchased,
  }));
}

// ---------------------------------------------------------------------------
// Revenue share
// ---------------------------------------------------------------------------

export const FALLBACK_TEACHER_SHARE_BPS = 7000;

/** The share in force for a teacher at an instant: own row, else platform default, else 70%. */
export async function revenueShareAt(tx: Tx | typeof prisma, mentorId: string, at: Date): Promise<{ bps: number; configId: string | null }> {
  const rows = await tx.revenueShareConfig.findMany({
    where: { effectiveFrom: { lte: at }, OR: [{ mentorId }, { mentorId: null }] },
    orderBy: { effectiveFrom: "desc" },
    select: { id: true, mentorId: true, teacherShareBps: true },
  });
  const own = rows.find((r) => r.mentorId === mentorId);
  const def = rows.find((r) => r.mentorId === null);
  const chosen = own ?? def;
  return chosen ? { bps: chosen.teacherShareBps, configId: chosen.id } : { bps: FALLBACK_TEACHER_SHARE_BPS, configId: null };
}

// ---------------------------------------------------------------------------
// Class completion -> credit deduction + teacher earning
// ---------------------------------------------------------------------------

export type SyncOutcome =
  | { kind: "consumed"; lotId: string; teacherMinor: number }
  | { kind: "reversed"; lotId: string }
  | { kind: "unchanged" }
  | { kind: "no_credit" }
  | { kind: "no_package" };

/**
 * How many classes this lot has already delivered (net of reversals). Read
 * BEFORE posting a new consumption, under the wallet lock, it is exactly the
 * 0-based slice index the new class recognises.
 */
async function deliveredCount(tx: Tx, lotId: string): Promise<number> {
  const agg = await tx.walletTransaction.aggregate({
    where: {
      studentPackageId: lotId,
      OR: [{ type: { in: CONSUMPTION_TYPES } }, { type: "CREDIT_REVERSAL", referenceType: "Booking" }],
    },
    _sum: { credits: true },
  });
  return Math.max(0, -(agg._sum.credits ?? 0));
}

/**
 * Brings a class's credit + earning in line with its status. Safe to call any
 * number of times: COMPLETED twice deducts once; COMPLETED → NO_SHOW (under a
 * no-deduct policy) reverses with compensating rows.
 *
 * Must run inside a transaction; locks the student's wallet.
 */
export async function syncBookingConsumption(tx: Tx, bookingId: string, policy: BillingPolicy, actorId: string | null): Promise<SyncOutcome> {
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, status: true, studentId: true, mentorId: true, subjectId: true, scheduledAt: true, completedAt: true, studentPackageId: true },
  });
  if (!booking) throw new BillingValidationError("Class not found");

  const wallet = await lockWallet(tx, booking.studentId);
  const decision = decideConsumption(booking.status, policy);

  const history = await tx.walletTransaction.findMany({
    where: { referenceType: "Booking", referenceId: bookingId },
    select: { id: true, credits: true, type: true, studentPackageId: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  const net = history.reduce((s, r) => s + r.credits, 0);
  const consumed = net < 0;
  const seq = history.length;

  const earnings = await tx.teacherEarning.aggregate({
    where: { bookingId },
    _sum: { revenueMinor: true, teacherAmountMinor: true, platformAmountMinor: true },
  });
  const earnedRevenue = earnings._sum.revenueMinor ?? 0;
  const earnedTeacher = earnings._sum.teacherAmountMinor ?? 0;
  const earnedPlatform = earnings._sum.platformAmountMinor ?? 0;
  const hasEarning = earnedRevenue !== 0 || earnedTeacher !== 0;

  const at = booking.completedAt ?? new Date();

  // --- Should consume but hasn't --------------------------------------
  if (decision.consume && !consumed) {
    const studentLots = await loadLotCandidates(tx, booking.studentId);
    if (studentLots.length === 0) return { kind: "no_package" };

    // Lots paid before the ledger existed get opened on first touch.
    for (const l of studentLots) {
      if (await openLegacyLot(tx, wallet, l.id, policy, actorId)) l.balance = await lotBalance(tx, l.id);
    }
    // The class's own history may have been posted by the legacy opening.
    const reHistory = await tx.walletTransaction.aggregate({ where: { referenceType: "Booking", referenceId: bookingId }, _sum: { credits: true } });
    if ((reHistory._sum.credits ?? 0) < 0) return { kind: "unchanged" };

    const lot = pickLot(studentLots, { subjectId: booking.subjectId, at: booking.scheduledAt, preferredLotId: booking.studentPackageId });
    if (!lot || !decision.type) return { kind: "no_credit" };
    const full = studentLots.find((l) => l.id === lot.id)!;
    const index = await deliveredCount(tx, lot.id);

    const posted = await postWalletTransaction(tx, wallet, {
      lotId: lot.id,
      type: decision.type,
      credits: -1,
      idempotencyKey: `booking:${bookingId}:consume:${seq}`,
      referenceType: "Booking",
      referenceId: bookingId,
      reason: decision.type === "CLASS_NO_SHOW" ? "Student no-show (policy: deduct)" : "Class completed",
      actorId,
    });
    if (booking.studentPackageId !== lot.id) {
      await tx.booking.update({ where: { id: bookingId }, data: { studentPackageId: lot.id } });
    }

    let teacherMinor = 0;
    if (decision.teacherPaid && !hasEarning) {
      const revenue = allocatedRevenueForClass(lotRevenueMinor(full), full.classesPurchased, index);
      const share = await revenueShareAt(tx, booking.mentorId, at);
      const split = splitRevenue(revenue, share.bps);
      await tx.teacherEarning.create({
        data: {
          mentorId: booking.mentorId,
          bookingId,
          studentPackageId: lot.id,
          walletTransactionId: posted.id,
          kind: "CLASS_EARNING",
          revenueMinor: split.revenueMinor,
          teacherShareBps: share.bps,
          teacherAmountMinor: split.teacherMinor,
          platformAmountMinor: split.platformMinor,
          revenueShareConfigId: share.configId,
          idempotencyKey: `booking:${bookingId}:earn:${seq}`,
          note: revenue === 0 ? "Credit carried no revenue (complimentary or beyond purchased count)" : null,
          createdById: actorId,
          earnedAt: at,
        },
      });
      teacherMinor = split.teacherMinor;
    }
    return { kind: "consumed", lotId: lot.id, teacherMinor };
  }

  // --- Consumed but shouldn't be (e.g. re-marked absent under NO_DEDUCT) --
  if (!decision.consume && consumed) {
    const lastConsume = [...history].reverse().find((r) => CONSUMPTION_TYPES.includes(r.type));
    const lotId = lastConsume?.studentPackageId;
    if (!lotId) throw new BillingStateError("Can't find the package this class was deducted from.");
    await postWalletTransaction(tx, wallet, {
      lotId,
      type: "CREDIT_REVERSAL",
      credits: 1,
      idempotencyKey: `booking:${bookingId}:reverse:${seq}`,
      referenceType: "Booking",
      referenceId: bookingId,
      reason: `Class is now ${booking.status.toLowerCase()} — credit returned`,
      actorId,
    });
    if (hasEarning) await reverseEarning(tx, booking.mentorId, bookingId, seq, { earnedRevenue, earnedTeacher, earnedPlatform }, actorId, "Class no longer counts as delivered");
    return { kind: "reversed", lotId };
  }

  // --- Still consumed; teacher-paid flag may have flipped -----------------
  if (decision.consume && consumed) {
    if (!decision.teacherPaid && hasEarning) {
      await reverseEarning(tx, booking.mentorId, bookingId, seq, { earnedRevenue, earnedTeacher, earnedPlatform }, actorId, "No-show: teacher not paid under current policy");
    }
    // The reverse direction (no-show → completed after an unpaid no-show) is
    // left to reconciliation + an admin ADJUSTMENT: re-deriving the slice
    // index of an old consumption is ambiguous once other classes followed.
  }
  return { kind: "unchanged" };
}

async function reverseEarning(
  tx: Tx,
  mentorId: string,
  bookingId: string,
  seq: number,
  sums: { earnedRevenue: number; earnedTeacher: number; earnedPlatform: number },
  actorId: string | null,
  note: string,
) {
  const last = await tx.teacherEarning.findFirst({ where: { bookingId }, orderBy: { createdAt: "desc" }, select: { teacherShareBps: true, studentPackageId: true, revenueShareConfigId: true } });
  await tx.teacherEarning.create({
    data: {
      mentorId,
      bookingId,
      studentPackageId: last?.studentPackageId ?? null,
      kind: "REVERSAL",
      revenueMinor: -sums.earnedRevenue,
      teacherShareBps: last?.teacherShareBps ?? FALLBACK_TEACHER_SHARE_BPS,
      teacherAmountMinor: -sums.earnedTeacher,
      platformAmountMinor: -sums.earnedPlatform,
      revenueShareConfigId: last?.revenueShareConfigId ?? null,
      idempotencyKey: `booking:${bookingId}:earn-rev:${seq}`,
      note,
      createdById: actorId,
    },
  });
}

// ---------------------------------------------------------------------------
// Admin adjustments, expiry, refunds, read models
// ---------------------------------------------------------------------------

/**
 * A manual credit or debit. Always against a lot (so expiry and revenue stay
 * attributable), always with a reason, always audited by the caller. Extra
 * credits carry no revenue — the teacher earns ₹0 for them unless an admin
 * also posts an earning ADJUSTMENT.
 */
export async function adminAdjustCredits(policy: BillingPolicy, input: {
  studentId: string;
  lotId: string;
  credits: number;
  reason: string;
  actorId: string;
  /** Client-supplied nonce so a double-submitted form can't apply twice. */
  requestId: string;
}) {
  if (!input.reason.trim()) throw new BillingValidationError("A reason is required for every manual adjustment.");
  if (!Number.isInteger(input.credits) || input.credits === 0 || Math.abs(input.credits) > 500) {
    throw new BillingValidationError("Adjust by a whole number of credits between -500 and 500, not 0.");
  }
  return prisma.$transaction(async (tx) => {
    const lot = await tx.studentPackage.findUnique({ where: { id: input.lotId }, select: { studentId: true, activatedAt: true, status: true } });
    if (!lot || lot.studentId !== input.studentId) throw new BillingValidationError("That package doesn't belong to this student.");
    if (!lot.activatedAt) throw new BillingStateError("Credits can only be adjusted on a paid package.");
    const wallet = await lockWallet(tx, input.studentId);
    await openLegacyLot(tx, wallet, input.lotId, policy, input.actorId);
    const result = await postWalletTransaction(tx, wallet, {
      lotId: input.lotId,
      type: input.credits > 0 ? "ADMIN_CREDIT" : "ADMIN_DEBIT",
      credits: input.credits,
      idempotencyKey: `admin:${input.requestId}`,
      referenceType: "Admin",
      referenceId: input.actorId,
      reason: input.reason.trim(),
      actorId: input.actorId,
    });
    if (result.applied && result.lotBalanceAfter > 0 && lot.status === "EXHAUSTED") {
      await tx.studentPackage.update({ where: { id: input.lotId }, data: { status: "ACTIVE" } });
    }
    return result;
  });
}

/** Expires the unused balance of every lot past its validity. Idempotent per lot. */
export async function expireLapsedLots(now = new Date(), actorId: string | null = null): Promise<{ lots: number; credits: number }> {
  const lapsed = await prisma.studentPackage.findMany({
    where: { validUntil: { lt: now }, activatedAt: { not: null }, status: { in: ["ACTIVE", "EXHAUSTED"] } },
    select: { id: true, studentId: true },
    take: 500,
  });
  let credits = 0;
  for (const lot of lapsed) {
    await prisma.$transaction(async (tx) => {
      const wallet = await lockWallet(tx, lot.studentId);
      // Future classes still booked against the lot keep their credit.
      const reserved = await tx.booking.count({ where: { studentPackageId: lot.id, status: { in: ["PENDING", "CONFIRMED"] } } });
      const balance = await lotBalance(tx, lot.id);
      const hasPurchase = await tx.walletTransaction.findUnique({ where: { idempotencyKey: `purchase:${lot.id}` }, select: { id: true } });
      const expiring = hasPurchase ? balance - reserved : 0;
      const priorExpiries = await tx.walletTransaction.count({ where: { studentPackageId: lot.id, type: "CREDIT_EXPIRY" } });
      if (expiring > 0) {
        await postWalletTransaction(tx, wallet, {
          lotId: lot.id,
          type: "CREDIT_EXPIRY",
          credits: -expiring,
          idempotencyKey: `expire:${lot.id}:${priorExpiries}`,
          referenceType: "Expiry",
          referenceId: lot.id,
          reason: "Package validity ended with credits unused",
          actorId,
        });
        credits += expiring;
      }
      if (reserved === 0) await tx.studentPackage.update({ where: { id: lot.id }, data: { status: "EXPIRED" } });
    });
  }
  return { lots: lapsed.length, credits };
}

/**
 * Admin-approved validity extension. If the lot already expired, the expired
 * credits are reinstated with a compensating CREDIT_REVERSAL.
 */
export async function extendLotValidity(input: { lotId: string; newValidUntil: Date; reason: string; actorId: string }) {
  if (!input.reason.trim()) throw new BillingValidationError("A reason is required.");
  return prisma.$transaction(async (tx) => {
    const lot = await tx.studentPackage.findUnique({ where: { id: input.lotId }, select: { id: true, studentId: true, validUntil: true, status: true, activatedAt: true } });
    if (!lot || !lot.activatedAt) throw new BillingValidationError("Only a paid package can be extended.");
    if (lot.validUntil && input.newValidUntil.getTime() <= lot.validUntil.getTime()) throw new BillingValidationError("The new date must be after the current expiry.");
    const wallet = await lockWallet(tx, lot.studentId);
    const expired = await tx.walletTransaction.aggregate({
      where: { studentPackageId: lot.id, OR: [{ type: "CREDIT_EXPIRY" }, { type: "CREDIT_REVERSAL", referenceType: "Expiry" }] },
      _sum: { credits: true },
    });
    const toReinstate = -(expired._sum.credits ?? 0);
    if (toReinstate > 0) {
      const n = await tx.walletTransaction.count({ where: { studentPackageId: lot.id, type: "CREDIT_REVERSAL", referenceType: "Expiry" } });
      await postWalletTransaction(tx, wallet, {
        lotId: lot.id,
        type: "CREDIT_REVERSAL",
        credits: toReinstate,
        idempotencyKey: `unexpire:${lot.id}:${n}`,
        referenceType: "Expiry",
        referenceId: lot.id,
        reason: `Validity extended: ${input.reason.trim()}`,
        actorId: input.actorId,
      });
    }
    const balance = await lotBalance(tx, lot.id);
    await tx.studentPackage.update({
      where: { id: lot.id },
      data: { validUntil: input.newValidUntil, status: balance > 0 ? "ACTIVE" : lot.status === "EXPIRED" ? "EXHAUSTED" : lot.status },
    });
    return { reinstated: toReinstate, previousValidUntil: lot.validUntil };
  });
}

export type WalletSummary = {
  walletId: string | null;
  available: number;
  creditsPurchased: number;
  creditsConsumed: number;
  creditsExpired: number;
  creditsAdjusted: number;
  /** Booked future classes holding a credit. */
  reserved: number;
  lots: { id: string; name: string; status: string; billingCycle: string | null; balance: number; validUntil: string | null; classesPurchased: number }[];
};

/** Ledger-derived wallet view (never the cache), for dashboards. */
export async function loadWalletSummary(studentId: string): Promise<WalletSummary> {
  const [wallet, lots, sums, byType, reserved] = await Promise.all([
    prisma.classWallet.findUnique({ where: { studentId }, select: { id: true } }),
    prisma.studentPackage.findMany({
      where: { studentId, activatedAt: { not: null } },
      select: { id: true, name: true, status: true, billingCycle: true, validUntil: true, classesPurchased: true },
      orderBy: { activatedAt: "desc" },
    }),
    prisma.walletTransaction.groupBy({ by: ["studentPackageId"], where: { studentId }, _sum: { credits: true } }),
    prisma.walletTransaction.groupBy({ by: ["type", "referenceType"], where: { studentId }, _sum: { credits: true } }),
    prisma.booking.count({ where: { studentId, status: { in: ["PENDING", "CONFIRMED"] }, studentPackageId: { not: null } } }),
  ]);
  const bal = new Map(sums.map((s) => [s.studentPackageId, s._sum.credits ?? 0]));
  const t = (pred: (type: string, ref: string | null) => boolean) =>
    byType.filter((r) => pred(r.type, r.referenceType)).reduce((s, r) => s + (r._sum.credits ?? 0), 0);
  const purchased = t((type) => type === "PACKAGE_PURCHASE");
  const consumed = -t((type, ref) => type === "CLASS_COMPLETED" || type === "CLASS_NO_SHOW" || (type === "CREDIT_REVERSAL" && ref === "Booking"));
  const expired = -t((type, ref) => type === "CREDIT_EXPIRY" || (type === "CREDIT_REVERSAL" && ref === "Expiry"));
  const total = [...bal.values()].reduce((s, v) => s + v, 0);
  return {
    walletId: wallet?.id ?? null,
    available: total,
    creditsPurchased: purchased,
    creditsConsumed: consumed,
    creditsExpired: expired,
    creditsAdjusted: total - purchased + consumed + expired,
    reserved,
    lots: lots.map((l) => ({
      id: l.id,
      name: l.name,
      status: l.status,
      billingCycle: l.billingCycle,
      balance: bal.get(l.id) ?? 0,
      validUntil: l.validUntil?.toISOString() ?? null,
      classesPurchased: l.classesPurchased,
    })),
  };
}
