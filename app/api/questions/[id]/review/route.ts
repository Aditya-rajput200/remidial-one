import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { submitForReview, withdrawFromReview } from "@/lib/questionbank/review";

const bodySchema = z.object({ action: z.enum(["submit", "withdraw"]) });

/**
 * Author-side review actions on a question's current version: submit it to
 * the review queue (checks classification, rubric/explanation and exact
 * duplicates first) or withdraw a pending submission to keep editing.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("MENTOR", "CONTENT_MANAGER", "ADMIN", "SUPER_ADMIN");
    const { id } = await params;
    const { action } = bodySchema.parse(await request.json());
    const version = action === "submit" ? await submitForReview(id, user) : await withdrawFromReview(id, user);
    return NextResponse.json({ version: { id: version.id, versionNo: version.versionNo, reviewStatus: version.reviewStatus } });
  } catch (error) {
    return errorResponse(error);
  }
}
