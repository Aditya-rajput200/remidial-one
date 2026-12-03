import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { notifyPermissionHolders } from "@/lib/notifications/create";
import { syncBookingConsumption, type SyncOutcome } from "@/lib/billing/ledger";
import { billingStorageReady, getBillingPolicy } from "@/lib/billing/settings";

/**
 * A class was delivered but no credit covered it (no balance on any eligible
 * package). The class still counts as completed — the teacher taught it — but
 * finance is told straight away and reconciliation keeps it open until a
 * human resolves it (top-up, adjustment, or write-off). Never silent.
 */
export async function reportCreditShortfall(bookingId: string, outcome: SyncOutcome): Promise<void> {
  if (outcome.kind !== "no_credit") return;
  const b = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { studentId: true, student: { select: { user: { select: { name: true } } } } },
  });
  await recordAuditLog({
    actorId: null,
    action: AUDIT_ACTIONS.CREDIT_SHORTFALL,
    resourceType: "Booking",
    resourceId: bookingId,
    metadata: { studentId: b?.studentId },
  });
  await notifyPermissionHolders("payments.read", {
    type: "PACKAGE_LOW_BALANCE",
    title: `Class completed without a class credit: ${b?.student.user.name ?? "student"}`,
    body: "No paid package had credit left. Review in Billing → Reconciliation.",
    linkUrl: b ? `/admin/students/${b.studentId}` : "/admin/billing?tab=reconciliation",
  });
}

/**
 * Marks a booking COMPLETED and posts its credit + earning in one
 * transaction. Used by the teacher's "mark complete" action (the report flow
 * in lib/classes/reports.ts does the same inside its own transaction).
 */
export async function completeBookingWithLedger(bookingId: string, actorId: string) {
  const ledgerReady = await billingStorageReady();
  const policy = ledgerReady ? await getBillingPolicy() : null;
  let outcome: SyncOutcome | null = null;
  const updated = await prisma.$transaction(
    async (tx) => {
      const row = await tx.booking.update({
        where: { id: bookingId },
        data: { status: "COMPLETED", completedAt: new Date() },
        select: { id: true, status: true, completedAt: true },
      });
      if (policy) outcome = await syncBookingConsumption(tx, bookingId, policy, actorId);
      return row;
    },
    { timeout: 20_000 },
  );
  if (outcome) await reportCreditShortfall(bookingId, outcome);
  return updated;
}
