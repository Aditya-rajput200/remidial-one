import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { removeUnavailability } from "@/lib/teachers/availability";

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ entryId: string }> }) {
  try {
    const user = await requireRole("MENTOR");
    const { entryId } = await params;
    const mentor = await prisma.mentorProfile.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
    // Scoped by mentorId inside, so a teacher can only remove their own leave.
    await removeUnavailability(user.id, mentor.id, entryId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
