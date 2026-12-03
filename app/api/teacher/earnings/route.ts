import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/rbac";
import { BillingNotFoundError } from "@/lib/billing/errors";
import { teacherEarningsView } from "@/lib/billing/queries";

/** The signed-in teacher's own earnings only. */
export async function GET() {
  try {
    const user = await requireRole("MENTOR");
    const mentor = await prisma.mentorProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!mentor) throw new BillingNotFoundError("Teacher profile not found");
    return NextResponse.json(await teacherEarningsView(mentor.id));
  } catch (error) {
    return errorResponse(error);
  }
}
