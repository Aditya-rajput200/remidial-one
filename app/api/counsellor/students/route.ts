import { NextRequest, NextResponse } from "next/server";
import { parseStudentCodeQuery } from "@/lib/students/code";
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
    // Brief §9.1 filters (all optional, additive to the original scope/search).
    const subjectId = searchParams.get("subjectId");
    const mentorId = searchParams.get("mentorId");
    const grade = searchParams.get("grade")?.trim();
    const accountStatus = searchParams.get("status");
    const paymentFilter = searchParams.get("payment"); // paid | awaiting | none
    const packageId = searchParams.get("packageId");
    const enrolledFrom = searchParams.get("enrolledFrom");
    const enrolledTo = searchParams.get("enrolledTo");
    const extra: Prisma.StudentProfileWhereInput[] = [];
    if (subjectId) extra.push({ requirements: { some: { subjectId, status: "ACTIVE" } } });
    if (mentorId) extra.push({ requirements: { some: { assignedMentorId: mentorId, status: "ACTIVE" } } });
    if (grade) extra.push({ grade: { contains: grade, mode: "insensitive" } });
    if (accountStatus === "active") extra.push({ user: { status: "ACTIVE" } });
    if (accountStatus === "inactive") extra.push({ user: { status: { not: "ACTIVE" } } });
    if (paymentFilter === "paid") extra.push({ packages: { some: { status: "ACTIVE" } } });
    if (paymentFilter === "awaiting") extra.push({ packages: { some: { status: "AWAITING_PAYMENT" } } });
    if (paymentFilter === "none") extra.push({ packages: { none: {} } });
    if (packageId) extra.push({ packages: { some: { packageId } } });
    if (enrolledFrom || enrolledTo) {
      extra.push({
        onboardedAt: {
          ...(enrolledFrom ? { gte: new Date(enrolledFrom) } : {}),
          ...(enrolledTo ? { lte: new Date(`${enrolledTo}T23:59:59`) } : {}),
        },
      });
    }

    const where: Prisma.StudentProfileWhereInput = {
      ...(scope === "mine" ? { assignedCounsellorId: actor.id } : {}),
      ...(scope === "unassigned" ? { assignedCounsellorId: null } : {}),
      ...(q
        ? {
            OR: [
              { user: { name: { contains: q, mode: "insensitive" } } },
              { user: { email: { contains: q, mode: "insensitive" } } },
              { phone: { contains: q, mode: "insensitive" } },
              // "a01", "A1", "a-01" all find student A01.
              ...(parseStudentCodeQuery(q) ? [{ studentCode: parseStudentCodeQuery(q)! }] : []),
              { studentCode: { startsWith: q.toUpperCase() } },
            ],
          }
        : {}),
      ...(extra.length ? { AND: extra } : {}),
    };

    const [students, total] = await prisma.$transaction([
      prisma.studentProfile.findMany({
        where,
        select: {
          id: true,
          studentCode: true,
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
          packages: {
            where: { status: { not: "CANCELLED" } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { name: true, status: true },
          },
          bookings: {
            where: { status: { in: ["PENDING", "CONFIRMED"] }, scheduledAt: { gte: new Date() } },
            orderBy: { scheduledAt: "asc" },
            take: 1,
            select: { scheduledAt: true, subject: { select: { name: true } } },
          },
          parentLinks: {
            where: { status: "APPROVED" },
            take: 1,
            select: { parent: { select: { user: { select: { name: true } } } } },
          },
        },
        orderBy: [{ onboardedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
        take: limit,
        skip: offset,
      }),
      prisma.studentProfile.count({ where }),
    ]);

    // Completed classes per student on this page — one grouped query.
    const completed = await prisma.booking.groupBy({
      by: ["studentId"],
      where: { studentId: { in: students.map((st) => st.id) }, status: "COMPLETED" },
      _count: { _all: true },
    });
    const completedBy = new Map(completed.map((c) => [c.studentId, c._count._all]));
    return NextResponse.json({
      students: students.map((st) => ({ ...st, classesCompleted: completedBy.get(st.id) ?? 0 })),
      total,
      limit,
      offset,
      scope,
    });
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
