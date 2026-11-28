import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { parsePagination } from "@/lib/api/pagination";
import { errorResponse } from "@/lib/api/respond";
import { onboardStudent } from "@/lib/students/onboarding";
import { onboardStudentSchema } from "@/lib/validation/students";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * The counsellor's student roster. `scope=mine` is the default working view —
 * students this counsellor owns — with `all` and `unassigned` for triage.
 * Unlike /api/admin/students this returns the onboarding state (requirements,
 * assigned teachers, parent links) the counsellor workflow is built around.
 */
export async function GET(request: NextRequest) {
  try {
    const actor = await requirePermission("students.read");
    const { searchParams } = request.nextUrl;
    const { limit, offset } = parsePagination(searchParams);
    const q = searchParams.get("q")?.trim();
    const scope = searchParams.get("scope") ?? "mine";

    const where: Prisma.StudentProfileWhereInput = {
      ...(scope === "mine" ? { assignedCounsellorId: actor.id } : {}),
      ...(scope === "unassigned" ? { assignedCounsellorId: null } : {}),
      ...(q
        ? {
            OR: [
              { user: { name: { contains: q, mode: "insensitive" } } },
              { user: { email: { contains: q, mode: "insensitive" } } },
              { phone: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [students, total] = await prisma.$transaction([
      prisma.studentProfile.findMany({
        where,
        select: {
          id: true,
          grade: true,
          board: true,
          phone: true,
          onboardedAt: true,
          user: { select: { id: true, name: true, email: true, status: true, createdAt: true } },
          assignedCounsellor: { select: { id: true, name: true } },
          requirements: {
            where: { status: "ACTIVE" },
            select: {
              id: true,
              subject: { select: { name: true } },
              assignedMentor: { select: { id: true, user: { select: { name: true } } } },
            },
          },
          _count: { select: { bookings: true, parentLinks: true } },
        },
        orderBy: [{ onboardedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
        take: limit,
        skip: offset,
      }),
      prisma.studentProfile.count({ where }),
    ]);

    return NextResponse.json({ students, total, limit, offset, scope });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Onboards a student: creates or converts the account, writes the subject
 * requirements with their teacher assignments, links the parent, and closes
 * the originating inquiry. See lib/students/onboarding.ts for the transaction
 * boundary and the duplicate-prevention rule.
 */
export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("students.onboard");
    const input = onboardStudentSchema.parse(await request.json());
    const result = await onboardStudent(actor, input);
    return NextResponse.json(result, { status: result.created ? 201 : 200 });
  } catch (error) {
    return errorResponse(error);
  }
}
