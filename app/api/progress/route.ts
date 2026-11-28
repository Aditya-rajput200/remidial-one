import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { loadProgressReport } from "@/lib/progress/report";

/**
 * A student's progress report, built from the teachers' class reports and
 * homework. `studentId` is optional for a student, who always gets their own;
 * everyone else names the student and is scoped by lib/progress/report.ts.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    let studentId = request.nextUrl.searchParams.get("studentId");

    if (!studentId && user.role === "STUDENT") {
      const own = await prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
      studentId = own?.id ?? null;
    }
    if (!studentId) return NextResponse.json({ error: "Name a student." }, { status: 400 });

    return NextResponse.json({ report: await loadProgressReport(user, studentId) });
  } catch (error) {
    return errorResponse(error);
  }
}
