import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";

// Pickers for the lead pages: counsellors (anyone who can own a lead),
// active packages (real catalog prices — never hardcoded in the UI),
// subjects and grades.
export async function GET() {
  try {
    await requirePermission("leads.read");
    const [staff, packages, subjects, grades] = await Promise.all([
      prisma.user.findMany({
        where: { status: "ACTIVE", role: { in: ["COUNSELOR", "ADMIN", "SUPER_ADMIN", "SUPPORT_AGENT"] } },
        select: { id: true, name: true, role: true },
        orderBy: { name: "asc" },
      }),
      prisma.package.findMany({
        where: { isActive: true },
        select: { id: true, name: true, kind: true, classCount: true, priceMinor: true, currency: true, validityDays: true },
        orderBy: { priceMinor: "asc" },
      }),
      prisma.subject.findMany({ where: { isPublished: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.grade.findMany({ select: { id: true, name: true, range: true }, orderBy: { name: "asc" } }),
    ]);
    const flags = await Promise.all(staff.map((u) => userHasPermission(u, "leads.manage")));
    return NextResponse.json({
      counselors: staff.filter((_, i) => flags[i]).map(({ id, name, role }) => ({ id, name, role })),
      packages,
      subjects,
      grades,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
