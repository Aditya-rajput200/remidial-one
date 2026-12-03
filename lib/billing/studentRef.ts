import "server-only";
import { prisma } from "@/lib/db/prisma";
import { BillingNotFoundError } from "@/lib/billing/errors";

/** "me" → the signed-in student's profile id; anything else passes through (access is checked separately). */
export async function resolveStudentRef(user: { id: string }, ref: string): Promise<string> {
  if (ref !== "me") return ref;
  const s = await prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (!s) throw new BillingNotFoundError("Student not found");
  return s.id;
}
