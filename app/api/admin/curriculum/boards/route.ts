import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { createBoard } from "@/lib/curriculum/catalog";
import { boardCreateSchema } from "@/lib/validation/curriculum";

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const body = boardCreateSchema.parse(await request.json());
    return NextResponse.json({ board: await createBoard(body, actor) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
