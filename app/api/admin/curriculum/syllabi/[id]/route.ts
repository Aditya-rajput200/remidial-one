import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { deleteSyllabus, getSyllabusTree, listAdoptableLegacyChapters, updateSyllabus } from "@/lib/curriculum/syllabus";
import { syllabusUpdateSchema } from "@/lib/validation/curriculum";

type Params = { params: Promise<{ id: string }> };

/** Full editable tree + the legacy chapters of the same subject that could be adopted into it. */
export async function GET(_request: Request, { params }: Params) {
  try {
    await requirePermission("curriculum.manage");
    const { id } = await params;
    const [tree, adoptableChapters] = await Promise.all([getSyllabusTree(id), listAdoptableLegacyChapters(id)]);
    return NextResponse.json({ ...tree, adoptableChapters });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const { id } = await params;
    const body = syllabusUpdateSchema.parse(await request.json());
    return NextResponse.json({ syllabus: await updateSyllabus(id, body, actor) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const { id } = await params;
    await deleteSyllabus(id, actor);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
