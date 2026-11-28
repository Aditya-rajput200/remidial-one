import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { listThreads, resolveViewer } from "@/lib/messages/service";

/**
 * The inbox for the signed-in student or teacher. Which conversations exist
 * is derived server-side from the assignment graph (see
 * lib/messages/service.ts) — the client never names a counterpart here.
 */
export async function GET() {
  try {
    const user = await requireUser();
    const viewer = await resolveViewer(user);
    const threads = await listThreads(viewer);
    return NextResponse.json({ threads });
  } catch (error) {
    return errorResponse(error);
  }
}
