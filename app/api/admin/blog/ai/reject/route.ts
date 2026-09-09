import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { rejectSchema } from "@/lib/validation/blog-ai";
import { serializeDraft } from "@/lib/blog-ai/serialize";

// Marks a draft rejected. Does not touch any published BlogPost — rejecting
// something that was already published is not the path for that (edit/
// unpublish the post itself), so we block it.
export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("cms.update");
    const { blogPostId, reason } = rejectSchema.parse(await request.json());

    const draft = await prisma.aiBlogDraft.findUnique({ where: { id: blogPostId } });
    if (!draft) return NextResponse.json({ error: "Draft not found" }, { status: 404 });
    if (draft.status === "PUBLISHED") {
      return NextResponse.json({ error: "This draft is already published and can't be rejected." }, { status: 409 });
    }

    const updated = await prisma.aiBlogDraft.update({
      where: { id: blogPostId },
      data: { status: "REJECTED", rejectionReason: reason?.trim() || null },
    });

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_REJECTED",
      resourceType: "AiBlogDraft",
      resourceId: blogPostId,
      metadata: { reason: reason?.trim() || null },
    });

    return NextResponse.json({ draft: serializeDraft(updated) });
  } catch (error) {
    return errorResponse(error);
  }
}
