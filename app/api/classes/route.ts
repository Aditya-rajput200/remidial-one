import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { scheduleClasses } from "@/lib/classes/scheduling";
import { scheduleClassSchema } from "@/lib/validation/classes";

/**
 * Schedules a class (or a weekly series) against a student's subject
 * enrollment. Counsellor/admin only — students and teachers cannot schedule,
 * which is the whole point of the counsellor-gated model.
 *
 * A series is all-or-nothing: see lib/classes/scheduling.ts.
 */
export async function POST(request: NextRequest) {
  try {
    const actor = await requirePermission("classes.schedule");
    const input = scheduleClassSchema.parse(await request.json());
    const result = await scheduleClasses(actor, input);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
