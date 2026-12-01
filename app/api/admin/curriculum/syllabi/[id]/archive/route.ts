import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { archiveSyllabus } from "@/lib/curriculum/syllabus";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const { id } = await params;
    return NextResponse.json({ syllabus: await archiveSyllabus(id, actor) });
  } catch (error) {
    return errorResponse(error);
  }
}
