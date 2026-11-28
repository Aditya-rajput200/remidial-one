import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { actOnHomework, removeHomework } from "@/lib/classes/reports";
import { homeworkActionSchema } from "@/lib/validation/reports";

/** submit (student) · review (teacher) · edit (teacher, before hand-in). */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const action = homeworkActionSchema.parse(await request.json());
    return NextResponse.json({ homework: await actOnHomework(user, id, action) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    return NextResponse.json(await removeHomework(user, id));
  } catch (error) {
    return errorResponse(error);
  }
}
