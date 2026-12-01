import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { approvedChildren } from "@/lib/parents/overview";

// The signed-in parent's linked children (APPROVED links only).
export async function GET() {
  try {
    const user = await requireRole("PARENT");
    return NextResponse.json({ children: await approvedChildren(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}
