import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import type { WriterStatus } from "@/lib/generated/prisma/enums";

const STATUSES: WriterStatus[] = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"];

export async function GET(request: NextRequest) {
  try {
    await requirePermission("cms.read");
    const raw = request.nextUrl.searchParams.get("status");
    const status = STATUSES.includes(raw as WriterStatus) ? (raw as WriterStatus) : "PENDING";

    const [writers, grouped] = await Promise.all([
      prisma.writerProfile.findMany({
        where: { status },
        orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
        include: {
          user: {
            select: {
              email: true,
              role: true,
              createdAt: true,
              _count: { select: { blogPostsAuthored: { where: { status: "PUBLISHED" } } } },
            },
          },
          reviewedBy: { select: { name: true } },
        },
      }),
      prisma.writerProfile.groupBy({ by: ["status"], _count: true }),
    ]);

    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<WriterStatus, number>;
    for (const g of grouped) counts[g.status] = g._count;

    return NextResponse.json({ writers, counts });
  } catch (error) {
    return errorResponse(error);
  }
}
