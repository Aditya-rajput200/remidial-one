import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { setCurrentAcademicYear } from "@/lib/curriculum/catalog";
import { academicYearUpdateSchema } from "@/lib/validation/curriculum";

/** The only mutable field is "make this the current year" — labels and dates are history. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const { id } = await params;
    academicYearUpdateSchema.parse(await request.json());
    return NextResponse.json({ academicYear: await setCurrentAcademicYear(id, actor) });
  } catch (error) {
    return errorResponse(error);
  }
}
