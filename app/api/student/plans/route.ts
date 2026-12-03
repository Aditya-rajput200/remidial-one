import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { plansForStudent } from "@/lib/plans/plans";

/** The active learning plans with the hourly fee for the caller's own class. */
export async function GET() {
  try {
    const user = await requireRole("STUDENT");
    return NextResponse.json(await plansForStudent(user.id));
  } catch (error) {
    return errorResponse(error);
  }
}
