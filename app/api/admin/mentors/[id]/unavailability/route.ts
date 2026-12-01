import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { addUnavailability } from "@/lib/teachers/availability";
import { unavailabilitySchema } from "@/lib/validation/teachers";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("classes.schedule");
    const { id } = await params;
    const body = unavailabilitySchema.parse(await request.json());
    return NextResponse.json(await addUnavailability(actor.id, id, body), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
