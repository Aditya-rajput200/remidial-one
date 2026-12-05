import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { getDiscoverReadiness } from "@/lib/blog/discoverReadiness";

// GET /api/admin/blog/discover — Google Discover readiness of published posts
// (cover size, headline guard, last-72h posts) for the admin blog page card.
export async function GET() {
  try {
    await requirePermission("cms.read");
    return NextResponse.json(await getDiscoverReadiness());
  } catch (error) {
    return errorResponse(error);
  }
}
