import "server-only";
import { prisma } from "@/lib/db/prisma";
import { SchedulingValidationError } from "@/lib/classes/errors";
import { formatMinor } from "@/lib/payments/razorpay";

/**
 * Package balance accounting.
 *
 * Nothing here is stored. Scheduled, completed and no-show counts are derived
 * from the Booking rows pointing at a StudentPackage every time they're
 * asked for, which is what makes the brief's "handle cancelled and rescheduled
 * classes without duplicate charges or incorrect package balances" true for
 * free: a CANCELLED class stops being counted the moment it's cancelled, and a
 * rescheduled one is counted exactly once because the original moves to
 * RESCHEDULED while its replacement becomes CONFIRMED.
 *
 * "Scheduled" and "paid" are tracked separately, as the brief requires:
 * classesPurchased comes from the package, classesScheduled from bookings.
 */

// Statuses that hold an entitlement open. COMPLETED and NO_SHOW are counted
// separately below (both consume, but only COMPLETED is "taught"), and
// CANCELLED/RESCHEDULED release it.
const ACTIVE_BOOKING_STATUSES = ["PENDING", "CONFIRMED"] as const;

export type PackageBalance = {
  id: string;
  name: string;
  kind: string;
  status: string;
  currency: string;
  priceMinor: number;
  amountPaidMinor: number;
  outstandingMinor: number;
  classesPurchased: number;
  classesScheduled: number;
  classesCompleted: number;
  classesNoShow: number;
  /** purchased − (scheduled + completed + no-show). Can go negative only if a
   *  package was downgraded after classes were booked; surfaced, not clamped. */
  classesRemaining: number;
  validFrom: string | null;
  validUntil: string | null;
  paymentDueDate: string | null;
  activatedAt: string | null;
  subjects: { id: string; name: string }[];
  /** Any subject — an empty subject list means the package is unrestricted. */
  coversAnySubject: boolean;
  isExpired: boolean;
  lastPaymentStatus: string | null;
  paymentLinkUrl: string | null;
};

const packageSelect = {
  id: true,
  name: true,
  kind: true,
  status: true,
  currency: true,
  priceMinor: true,
  classesPurchased: true,
  validFrom: true,
  validUntil: true,
  paymentDueDate: true,
  activatedAt: true,
  subjects: { select: { id: true, name: true } },
  payments: {
    orderBy: { createdAt: "desc" },
    select: { status: true, amountMinor: true, providerLinkUrl: true },
  },
  bookings: { select: { status: true } },
} as const;

type RawPackage = {
  id: string;
  name: string;
  kind: string;
  status: string;
  currency: string;
  priceMinor: number;
  classesPurchased: number;
  validFrom: Date | null;
  validUntil: Date | null;
  paymentDueDate: Date | null;
  activatedAt: Date | null;
  subjects: { id: string; name: string }[];
  payments: { status: string; amountMinor: number; providerLinkUrl: string | null }[];
  bookings: { status: string }[];
};

function toBalance(row: RawPackage): PackageBalance {
  const scheduled = row.bookings.filter((b) =>
    (ACTIVE_BOOKING_STATUSES as readonly string[]).includes(b.status),
  ).length;
  const completed = row.bookings.filter((b) => b.status === "COMPLETED").length;
  const noShow = row.bookings.filter((b) => b.status === "NO_SHOW").length;

  const amountPaidMinor = row.payments
    .filter((payment) => payment.status === "PAID")
    .reduce((sum, payment) => sum + payment.amountMinor, 0);

  const live = row.payments.find((payment) => payment.status === "CREATED" || payment.status === "PENDING");

  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    status: row.status,
    currency: row.currency,
    priceMinor: row.priceMinor,
    amountPaidMinor,
    outstandingMinor: Math.max(0, row.priceMinor - amountPaidMinor),
    classesPurchased: row.classesPurchased,
    classesScheduled: scheduled,
    classesCompleted: completed,
    classesNoShow: noShow,
    classesRemaining: row.classesPurchased - (scheduled + completed + noShow),
    validFrom: row.validFrom?.toISOString() ?? null,
    validUntil: row.validUntil?.toISOString() ?? null,
    paymentDueDate: row.paymentDueDate?.toISOString() ?? null,
    activatedAt: row.activatedAt?.toISOString() ?? null,
    subjects: row.subjects,
    coversAnySubject: row.subjects.length === 0,
    isExpired: Boolean(row.validUntil && row.validUntil.getTime() < Date.now()),
    lastPaymentStatus: row.payments[0]?.status ?? null,
    paymentLinkUrl: live?.providerLinkUrl ?? null,
  };
}

export async function loadPackageBalances(studentProfileId: string): Promise<PackageBalance[]> {
  const rows = await prisma.studentPackage.findMany({
    where: { studentId: studentProfileId },
    select: packageSelect,
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });
  return rows.map((row) => toBalance(row as RawPackage));
}

export async function loadPackageBalance(studentPackageId: string): Promise<PackageBalance | null> {
  const row = await prisma.studentPackage.findUnique({
    where: { id: studentPackageId },
    select: packageSelect,
  });
  return row ? toBalance(row as RawPackage) : null;
}

// ---------------------------------------------------------------------------
// The advance-payment gate
// ---------------------------------------------------------------------------

/**
 * Strict mode refuses to schedule for a student with no package at all.
 *
 * It defaults OFF, and that is a deliberate migration choice rather than a
 * loose default: this platform already has students and classes that predate
 * advance payment, and switching enforcement on globally would freeze
 * scheduling for every one of them. Instead, enforcement is automatic *per
 * student* — see resolveCoverage: the moment a student has any package, they
 * must have a paid one with balance. Only the never-had-a-package case is
 * governed by this flag.
 */
const STRICT_ADVANCE_PAYMENT = process.env.ENFORCE_PACKAGE_BALANCE === "true";

export type Coverage =
  | { covered: true; studentPackageId: string; warnings: string[] }
  | { covered: false; studentPackageId: null; warnings: string[] };

/**
 * Decides which package a set of classes draws from, and refuses when the
 * student is on packages but has no balance to cover them.
 *
 * Picks the soonest-expiring eligible package so entitlement isn't wasted,
 * preferring one scoped to this subject over an unrestricted one.
 */
export async function resolveCoverage(args: {
  studentProfileId: string;
  subjectId: string;
  classCount: number;
  /** The latest class in the series — a package must still be valid then. */
  lastClassAt: Date;
  studentName: string;
}): Promise<Coverage> {
  const balances = await loadPackageBalances(args.studentProfileId);

  if (balances.length === 0) {
    if (STRICT_ADVANCE_PAYMENT) {
      throw new SchedulingValidationError(
        `${args.studentName} has no learning package. Assign one and collect payment before scheduling classes.`,
      );
    }
    return {
      covered: false,
      studentPackageId: null,
      warnings: [
        `${args.studentName} has no learning package, so this class isn't covered by advance payment. Assign a package to start tracking the balance.`,
      ],
    };
  }

  const eligible = balances
    .filter((balance) => balance.status === "ACTIVE")
    .filter((balance) => !balance.validUntil || new Date(balance.validUntil).getTime() >= args.lastClassAt.getTime())
    .filter((balance) => balance.coversAnySubject || balance.subjects.some((s) => s.id === args.subjectId))
    .filter((balance) => balance.classesRemaining >= args.classCount)
    // Subject-scoped first, then soonest expiry — spend the entitlement most
    // at risk of being wasted.
    .sort((a, b) => {
      if (a.coversAnySubject !== b.coversAnySubject) return a.coversAnySubject ? 1 : -1;
      const aUntil = a.validUntil ? new Date(a.validUntil).getTime() : Infinity;
      const bUntil = b.validUntil ? new Date(b.validUntil).getTime() : Infinity;
      return aUntil - bUntil;
    });

  const chosen = eligible[0];
  if (!chosen) {
    throw new SchedulingValidationError(explainNoCoverage(balances, args));
  }

  const warnings: string[] = [];
  const remainingAfter = chosen.classesRemaining - args.classCount;
  if (remainingAfter === 0) {
    warnings.push(`This uses the last of ${args.studentName}'s "${chosen.name}" package.`);
  } else if (remainingAfter <= 2) {
    warnings.push(
      `${remainingAfter} class${remainingAfter === 1 ? "" : "es"} left on "${chosen.name}" after this — arrange a renewal soon.`,
    );
  }

  return { covered: true, studentPackageId: chosen.id, warnings };
}

/** Says exactly *why* nothing covers this, so the counsellor knows what to fix. */
function explainNoCoverage(
  balances: PackageBalance[],
  args: { classCount: number; subjectId: string; lastClassAt: Date; studentName: string },
): string {
  const active = balances.filter((balance) => balance.status === "ACTIVE");

  if (active.length === 0) {
    const awaiting = balances.find((balance) => balance.status === "AWAITING_PAYMENT");
    if (awaiting) {
      return `${args.studentName}'s "${awaiting.name}" package is still awaiting payment (${formatMinor(
        awaiting.outstandingMinor,
        awaiting.currency,
      )} outstanding). Classes can be scheduled once the payment is verified.`;
    }
    const draft = balances.find((balance) => balance.status === "DRAFT");
    if (draft) {
      return `${args.studentName}'s "${draft.name}" package hasn't been sent for payment yet. Send the payment request first.`;
    }
    return `${args.studentName} has no active package. Assign one and collect payment before scheduling.`;
  }

  const short = active.find((balance) => balance.classesRemaining < args.classCount);
  if (short) {
    return `"${short.name}" has ${Math.max(0, short.classesRemaining)} class${
      short.classesRemaining === 1 ? "" : "es"
    } left but you're scheduling ${args.classCount}. Arrange an additional package, or schedule fewer classes.`;
  }

  const expiring = active.find(
    (balance) => balance.validUntil && new Date(balance.validUntil).getTime() < args.lastClassAt.getTime(),
  );
  if (expiring) {
    return `"${expiring.name}" expires on ${new Date(expiring.validUntil!).toLocaleDateString(
      "en-IN",
    )}, before the last class in this series. Shorten the series or renew the package.`;
  }

  const wrongSubject = active.every(
    (balance) => !balance.coversAnySubject && !balance.subjects.some((s) => s.id === args.subjectId),
  );
  if (wrongSubject) {
    return `${args.studentName}'s active package doesn't cover this subject. Assign one that does, or widen the existing package's subjects.`;
  }

  return `No active package covers these classes for ${args.studentName}.`;
}

/**
 * Recomputes a package's lifecycle status from its real balance. Called after
 * anything that changes consumption, so EXHAUSTED/EXPIRED are never stale.
 * Only ever moves ACTIVE <-> EXHAUSTED/EXPIRED: it will not resurrect a
 * CANCELLED package or activate an unpaid one.
 */
export async function refreshPackageStatus(studentPackageId: string): Promise<string | null> {
  const balance = await loadPackageBalance(studentPackageId);
  if (!balance) return null;
  if (!["ACTIVE", "EXHAUSTED", "EXPIRED"].includes(balance.status)) return balance.status;

  const next = balance.isExpired ? "EXPIRED" : balance.classesRemaining <= 0 ? "EXHAUSTED" : "ACTIVE";
  if (next === balance.status) return balance.status;

  await prisma.studentPackage.update({
    where: { id: studentPackageId },
    data: { status: next as "ACTIVE" | "EXHAUSTED" | "EXPIRED" },
  });
  return next;
}
