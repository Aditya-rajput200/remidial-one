import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { getVisitorOverview, parseRange } from "@/lib/analytics/visitors/queries";

/** Daily visitor series + headline tiles for the admin Overview. ?days=7|30|90 */
export async function GET(request: NextRequest) {
  try {
    await requirePermission("analytics.read");
    const days = parseRange(request.nextUrl.searchParams.get("days"));
    return NextResponse.json(await getVisitorOverview(days));
  } catch (error) {
    return errorResponse(error);
  }
}
