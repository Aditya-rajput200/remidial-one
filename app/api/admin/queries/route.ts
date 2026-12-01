import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { parsePagination } from "@/lib/api/pagination";
import { queryListSelect } from "@/lib/students/queries";
import type { Prisma } from "@/lib/generated/prisma/client";

// Admin queue of student queries. ?status=OPEN|IN_PROGRESS|RESOLVED|active,
// ?assignee=mine|unassigned, ?studentId=…, ?q=…
export async function GET(request: NextRequest) {
  try {
    const viewer = await requirePermission("support.read");
    const sp = request.nextUrl.searchParams;
    const { limit, offset } = parsePagination(sp);
    const status = sp.get("status") ?? "active";
    const and: Prisma.StudentQueryWhereInput[] = [];
    if (status === "active") and.push({ status: { in: ["OPEN", "IN_PROGRESS"] } });
    else if (status === "OPEN" || status === "IN_PROGRESS" || status === "RESOLVED") and.push({ status });
    if (sp.get("assignee") === "mine") and.push({ assignedToId: viewer.id });
    if (sp.get("assignee") === "unassigned") and.push({ assignedToId: null });
    if (sp.get("studentId")) and.push({ studentId: sp.get("studentId")! });
    const q = sp.get("q")?.trim();
    if (q) {
      and.push({
        OR: [
          { description: { contains: q, mode: "insensitive" } },
          { student: { user: { name: { contains: q, mode: "insensitive" } } } },
        ],
      });
    }
    const where = and.length ? { AND: and } : {};
    const [queries, total] = await prisma.$transaction([
      prisma.studentQuery.findMany({
        where,
        select: { ...queryListSelect, events: { orderBy: { createdAt: "asc" }, select: { toStatus: true, fromStatus: true, note: true, createdAt: true, actor: { select: { name: true } } } } },
        orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
        take: limit,
        skip: offset,
      }),
      prisma.studentQuery.count({ where }),
    ]);
    return NextResponse.json({ queries, total, limit, offset });
  } catch (error) {
    return errorResponse(error);
  }
}
