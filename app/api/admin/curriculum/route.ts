import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { getCurriculumCatalog } from "@/lib/curriculum/syllabus";

/** Boards (incl. inactive), academic years and subjects for the curriculum admin screens. */
export async function GET() {
  try {
    await requirePermission("curriculum.manage");
    return NextResponse.json(await getCurriculumCatalog({ includeInactiveBoards: true }));
  } catch (error) {
    return errorResponse(error);
  }
}
