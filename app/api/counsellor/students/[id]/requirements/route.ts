import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { addRequirement } from "@/lib/students/onboarding";
import { requirementInputSchema } from "@/lib/validation/students";

/** Adds a subject (and optionally its teacher) to an onboarded student. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("students.assign");
    const { id } = await params;
    const input = requirementInputSchema.parse(await request.json());

    const student = await prisma.studentProfile.findUnique({ where: { id }, select: { id: true } });
    if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });

    const result = await addRequirement(actor, id, input);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
