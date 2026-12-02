import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { decideReview } from "@/lib/questionbank/review";

const bodySchema = z.object({
  decision: z.enum(["APPROVE", "REQUEST_CHANGES"]),
  note: z.string().trim().max(2000).optional().nullable(),
});

/** Reviewer decision on one pending version. Reviewer ≠ author is enforced in decideReview. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const body = bodySchema.parse(await request.json());
    const version = await decideReview(id, body.decision, body.note ?? null, user);
    return NextResponse.json({ version: { id: version.id, reviewStatus: version.reviewStatus } });
  } catch (error) {
    return errorResponse(error);
  }
}
