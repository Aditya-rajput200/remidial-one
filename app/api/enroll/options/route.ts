import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { enrollmentBootstrap } from "@/lib/enrollment/settings";

// Public: the live enrollment config (class groups, plans per group, choices,
// demo pricing). Read fresh on every request so an admin change reaches the
// next family immediately — no caching, no redeploy.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await enrollmentBootstrap(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
