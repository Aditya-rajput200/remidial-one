import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { addUnavailability } from "@/lib/teachers/availability";
import { unavailabilitySchema } from "@/lib/validation/teachers";

// A teacher's own date-specific leave (on top of their weekly availability).
export async function GET() {
  try {
    const user = await requireRole("MENTOR");
    const mentor = await prisma.mentorProfile.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
    const entries = await prisma.mentorUnavailability.findMany({
      where: { mentorId: mentor.id, endsAt: { gte: new Date() } },
      orderBy: { startsAt: "asc" },
      select: { id: true, startsAt: true, endsAt: true, reason: true },
    });
    return NextResponse.json({ entries });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole("MENTOR");
    const mentor = await prisma.mentorProfile.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
    const body = unavailabilitySchema.parse(await request.json());
    return NextResponse.json(await addUnavailability(user.id, mentor.id, body), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
