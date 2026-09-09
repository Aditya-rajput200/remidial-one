import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { serializeDraft } from "@/lib/blog-ai/serialize";
import { patchDraftSchema } from "@/lib/validation/blog-ai";
import { SITE_URL } from "@/lib/seo";

// Full draft detail for the review UI.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("cms.read");
    const { id } = await params;

    const draft = await prisma.aiBlogDraft.findUnique({
      where: { id },
      include: { author: { select: { name: true } }, blogPost: { select: { slug: true, status: true } } },
    });
    if (!draft) return NextResponse.json({ error: "Draft not found" }, { status: 404 });

    const { author, blogPost, ...rest } = draft;
    return NextResponse.json({
      draft: serializeDraft(rest),
      authorName: author?.name ?? null,
      liveUrl: blogPost?.status === "PUBLISHED" ? `${SITE_URL}/blog/${blogPost.slug}` : null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

// Light field edits from the list: `autoApproved` (daily-cron greenlight) and
// `category` (grouping bucket).
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePermission("cms.update");
    const { id } = await params;
    const patch = patchDraftSchema.parse(await request.json());

    const existing = await prisma.aiBlogDraft.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Draft not found" }, { status: 404 });

    const draft = await prisma.aiBlogDraft.update({
      where: { id },
      data: {
        ...(patch.autoApproved !== undefined ? { autoApproved: patch.autoApproved } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
      },
    });

    await recordAuditLog({
      actorId: user.id,
      action:
        patch.category !== undefined
          ? "AI_BLOG_CATEGORY_CHANGED"
          : patch.autoApproved
            ? "AI_BLOG_AUTO_APPROVED"
            : "AI_BLOG_AUTO_APPROVAL_REMOVED",
      resourceType: "AiBlogDraft",
      resourceId: id,
      metadata: patch,
    });

    return NextResponse.json({ draft: serializeDraft(draft) });
  } catch (error) {
    return errorResponse(error);
  }
}

// Delete a draft. A published draft keeps its BlogPost (unpublish/delete that
// separately from the manual CMS) — we just detach and remove the draft row.
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePermission("cms.update");
    const { id } = await params;

    const draft = await prisma.aiBlogDraft.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!draft) return NextResponse.json({ error: "Draft not found" }, { status: 404 });

    await prisma.aiBlogDraft.delete({ where: { id } });

    await recordAuditLog({
      actorId: user.id,
      action: "AI_BLOG_DRAFT_DELETED",
      resourceType: "AiBlogDraft",
      resourceId: id,
      metadata: { status: draft.status },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
