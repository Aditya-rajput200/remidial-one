import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { loadClassRecord, submitClassReport } from "@/lib/classes/reports";
import { classReportSchema } from "@/lib/validation/reports";

/** The class's record — readable by its teacher, its student, approved parents, and staff. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    return NextResponse.json(await loadClassRecord(user, id));
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Files or edits the teacher's report. Filing it is what completes the class
 * (or marks it a no-show) — see lib/classes/reports.ts.
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = classReportSchema.parse(await request.json());
    return NextResponse.json(await submitClassReport(user, id, input));
  } catch (error) {
    return errorResponse(error);
  }
}
