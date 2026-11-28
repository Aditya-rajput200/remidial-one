import "server-only";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError } from "@/lib/auth/errors";
import { userHasPermission } from "@/lib/auth/rbac";
import type { User } from "@/lib/generated/prisma/client";

export type InvoiceLine = {
  description: string;
  quantity: number;
  unitAmountMinor: number;
  amountMinor: number;
};

/**
 * Loads a receipt the given user is allowed to see: the payer, the student
 * themselves, an **approved** parent of that student, or a staff member
 * holding `payments.read`.
 *
 * The parent branch re-derives the child list server-side from
 * ParentChildLink rather than trusting anything in the request — the same rule
 * the whole parent surface uses (docs/enhancement-audit-and-plan.md §8.3).
 * Denials are indistinguishable from "doesn't exist", so this never confirms
 * that another family's receipt is real.
 */
export async function loadAccessibleInvoice(invoiceId: string, user: Pick<User, "id" | "role">) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: {
      id: true,
      number: true,
      lineItems: true,
      totalMinor: true,
      currency: true,
      billedToName: true,
      billedToEmail: true,
      issuedAt: true,
      payment: {
        select: {
          id: true,
          status: true,
          amountMinor: true,
          currency: true,
          provider: true,
          providerPaymentId: true,
          verifiedAt: true,
          payerUserId: true,
        },
      },
      studentPackage: {
        select: {
          id: true,
          name: true,
          classesPurchased: true,
          validFrom: true,
          validUntil: true,
          student: {
            select: {
              id: true,
              userId: true,
              user: { select: { name: true } },
              parentLinks: {
                where: { status: "APPROVED" },
                select: { parent: { select: { userId: true } } },
              },
            },
          },
        },
      },
    },
  });

  if (!invoice) throw new ForbiddenError("Receipt not found");

  const student = invoice.studentPackage.student;
  const isPayer = invoice.payment?.payerUserId === user.id;
  const isStudent = student.userId === user.id;
  const isLinkedParent = student.parentLinks.some((link) => link.parent.userId === user.id);

  if (!isPayer && !isStudent && !isLinkedParent) {
    if (!(await userHasPermission(user, "payments.read"))) {
      throw new ForbiddenError("Receipt not found");
    }
  }

  return invoice;
}
