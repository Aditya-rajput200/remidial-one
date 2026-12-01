import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { updateBoard } from "@/lib/curriculum/catalog";
import { boardUpdateSchema } from "@/lib/validation/curriculum";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const { id } = await params;
    const body = boardUpdateSchema.parse(await request.json());
    return NextResponse.json({ board: await updateBoard(id, body, actor) });
  } catch (error) {
    return errorResponse(error);
  }
}
