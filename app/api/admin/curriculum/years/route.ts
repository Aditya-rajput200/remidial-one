import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { createAcademicYear } from "@/lib/curriculum/catalog";
import { academicYearCreateSchema } from "@/lib/validation/curriculum";

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const body = academicYearCreateSchema.parse(await request.json());
    return NextResponse.json({ academicYear: await createAcademicYear(body, actor) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
