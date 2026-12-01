import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { parsePagination } from "@/lib/api/pagination";
import type { Prisma } from "@/lib/generated/prisma/client";

// Parent Management list: one row per parent, with their linked children.
export async function GET(request: NextRequest) {
  try {
    await requirePermission("students.read");
    const sp = request.nextUrl.searchParams;
    const { limit, offset } = parsePagination(sp);
    const q = sp.get("q")?.trim();
    const where: Prisma.ParentProfileWhereInput = q
      ? {
          OR: [
            { user: { name: { contains: q, mode: "insensitive" } } },
            { user: { email: { contains: q, mode: "insensitive" } } },
            { phone: { contains: q } },
            { children: { some: { student: { user: { name: { contains: q, mode: "insensitive" } } } } } },
          ],
        }
      : {};
    const [parents, total] = await prisma.$transaction([
      prisma.parentProfile.findMany({
        where,
        select: {
          id: true,
          phone: true,
          city: true,
          country: true,
          communicationPreference: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true, status: true } },
          children: {
            select: { status: true, student: { select: { id: true, grade: true, user: { select: { name: true } } } } },
          },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
      prisma.parentProfile.count({ where }),
    ]);
    return NextResponse.json({ parents, total, limit, offset });
  } catch (error) {
    return errorResponse(error);
  }
}
