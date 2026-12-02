import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { decideReevaluation } from "@/lib/assessment/reevaluation";

const bodySchema = z.object({
  decision: z.enum(["ACCEPT", "REJECT"]),
  resolution: z.string().trim().max(1000).optional().nullable(),
});

/** Accept (reopens the answer for re-marking) or reject (with an explanation) a re-evaluation request. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("MENTOR", "ADMIN", "SUPER_ADMIN");
    const { id } = await params;
    const body = bodySchema.parse(await request.json());
    await decideReevaluation(id, body.decision, body.resolution ?? null, user);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
