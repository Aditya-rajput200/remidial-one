import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { cloneSyllabus } from "@/lib/curriculum/syllabus";
import { syllabusCloneSchema } from "@/lib/validation/curriculum";

/** Deep-copies a syllabus into a new DRAFT (next version, or into another academic year). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const { id } = await params;
    const body = syllabusCloneSchema.parse(await request.json().catch(() => ({})));
    return NextResponse.json({ syllabus: await cloneSyllabus(id, body, actor) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
