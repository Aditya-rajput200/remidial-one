import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { publishSyllabus } from "@/lib/curriculum/syllabus";

/** DRAFT → ACTIVE; any other ACTIVE version of the same board/class/subject/year is archived atomically. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const { id } = await params;
    return NextResponse.json({ result: await publishSyllabus(id, actor) });
  } catch (error) {
    return errorResponse(error);
  }
}
