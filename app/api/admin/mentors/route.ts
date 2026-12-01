import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { parsePagination } from "@/lib/api/pagination";
import { errorResponse } from "@/lib/api/respond";
import { listTeachers, type TeacherFilters } from "@/lib/teachers/queries";

/**
 * Teacher Management list (the existing mentor list, upgraded). Mentors only
 * appear here once they've finished onboarding — the in-pipeline statuses
 * live under /admin/teacher-onboarding; an explicit ?status= can still target
 * one of those. Workload, class and feedback figures are computed per page
 * (lib/teachers/queries.ts).
 */
export async function GET(request: NextRequest) {
  try {
    await requirePermission("mentors.read");
    const sp = request.nextUrl.searchParams;
    const { limit, offset } = parsePagination(sp);
    const availability = sp.get("availability");
    const sort = sp.get("sort");
    const filters: TeacherFilters = {
      q: sp.get("q")?.trim() || undefined,
      status: sp.get("status") || undefined,
      subjectId: sp.get("subjectId") || undefined,
      gradeId: sp.get("gradeId") || undefined,
      availability: availability === "declared" || availability === "none" ? availability : undefined,
      sort: sort === "students" || sort === "completed" || sort === "rating" || sort === "newest" ? sort : "name",
      limit,
      offset,
    };
    const { teachers, total } = await listTeachers(filters);
    return NextResponse.json({ mentors: teachers, total, limit, offset });
  } catch (error) {
    return errorResponse(error);
  }
}
