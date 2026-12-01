import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { queryListSelect, queryableStudentIds, raiseQuery } from "@/lib/students/queries";
import { raiseQuerySchema } from "@/lib/validation/queries";

// Student / parent side: list and raise queries. Scope is derived server-side
// from the caller (own profile, or APPROVED parent links) — never from input.
export async function GET() {
  try {
    const user = await requireRole("STUDENT", "PARENT");
    const ids = await queryableStudentIds(user);
    const queries = await prisma.studentQuery.findMany({
      where: { studentId: { in: ids } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        ...queryListSelect,
        // Internal assignee stays hidden from families.
        assignedTo: false,
        events: { orderBy: { createdAt: "asc" }, select: { toStatus: true, note: true, createdAt: true } },
      },
    });
    return NextResponse.json({ queries });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole("STUDENT", "PARENT");
    const body = raiseQuerySchema.parse(await request.json());
    const query = await raiseQuery(user, body);
    return NextResponse.json({ id: query.id, queryNumber: query.queryNumber }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
