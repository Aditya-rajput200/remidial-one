import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { setClassTopic } from "@/lib/classes/scheduling";
import { setTopicSchema } from "@/lib/validation/classes";

/**
 * Sets what a class will cover. Open to the class's own teacher and to
 * counsellors/admins (`classes.schedule`); the permission decision lives in
 * setClassTopic so every caller gets the same rule.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = setTopicSchema.parse(await request.json());
    const booking = await setClassTopic(user, id, input);
    return NextResponse.json({ booking });
  } catch (error) {
    return errorResponse(error);
  }
}
