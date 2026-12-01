import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { removeUnavailability } from "@/lib/teachers/availability";

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; entryId: string }> }) {
  try {
    const actor = await requirePermission("classes.schedule");
    const { id, entryId } = await params;
    await removeUnavailability(actor.id, id, entryId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
