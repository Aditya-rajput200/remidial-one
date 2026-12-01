import { NextResponse } from "next/server";
import { requireUser, getEffectivePermissions } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";

// The signed-in user's effective permission keys, so admin screens can hide
// actions (and nav entries) the user can't perform. Purely cosmetic: every
// API still enforces its own permission server-side.
export async function GET() {
  try {
    const user = await requireUser();
    const permissions = await getEffectivePermissions(user.id, user.role);
    return NextResponse.json({ role: user.role, permissions: [...permissions] });
  } catch (error) {
    return errorResponse(error);
  }
}
