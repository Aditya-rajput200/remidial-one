import "server-only";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";

/**
 * Permanently deletes student/parent leads (CounsellingRequest rows). Their
 * activity notes, stage history, attribution, demos and demo bookings go
 * with them (all onDelete: Cascade); a teacher lead created from one just
 * loses the back-link (SetNull).
 *
 * A lead with a PAID demo booking is skipped: deleting it would also delete
 * the payment record (Payment.demoBooking cascades), and money received has
 * to stay in the books.
 */
export async function deleteLeads(ids: string[], actorId: string): Promise<{ deleted: number; skippedPaid: string[] }> {
  const unique = [...new Set(ids)].slice(0, 500);
  if (unique.length === 0) return { deleted: 0, skippedPaid: [] };

  const paid = await prisma.counsellingRequest.findMany({
    where: { id: { in: unique }, demoBookings: { some: { payments: { some: { status: "PAID" } } } } },
    select: { id: true },
  });
  const skippedPaid = paid.map((p) => p.id);
  const toDelete = unique.filter((id) => !skippedPaid.includes(id));

  const leads = await prisma.counsellingRequest.findMany({
    where: { id: { in: toDelete } },
    select: { id: true, leadNumber: true, studentName: true, parentName: true, phone: true },
  });
  const { count } = await prisma.counsellingRequest.deleteMany({ where: { id: { in: leads.map((l) => l.id) } } });

  for (const lead of leads) {
    await recordAuditLog({
      actorId,
      action: "LEAD_DELETED",
      resourceType: "CounsellingRequest",
      resourceId: lead.id,
      metadata: { leadNumber: lead.leadNumber, name: lead.studentName || lead.parentName, phone: lead.phone },
    });
  }
  return { deleted: count, skippedPaid };
}
