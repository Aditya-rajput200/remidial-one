import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { listHomework } from "@/lib/classes/reports";

/** A student's own homework, or the homework a teacher has set (optionally for one student). */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const studentProfileId = request.nextUrl.searchParams.get("studentId") ?? undefined;
    return NextResponse.json({ homework: await listHomework(user, { studentProfileId }) });
  } catch (error) {
    return errorResponse(error);
  }
}
