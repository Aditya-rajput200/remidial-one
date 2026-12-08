import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { revalidateTestimonialPages, sendReviewRequest } from "@/lib/reviews/reviews.server";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({ action: z.enum(["publish", "unpublish", "resend"]) });

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const user = await requirePermission("leads.manage");
    const { id } = await params;
    const { action } = patchSchema.parse(await request.json());
    const review = await prisma.parentReview.findUnique({ where: { id } });
    if (!review) return NextResponse.json({ error: "Review not found." }, { status: 404 });

    if (action === "resend") {
      if (!review.email) return NextResponse.json({ error: "This family has no email address. Send the link on WhatsApp instead." }, { status: 400 });
      const res = await sendReviewRequest(review);
      if (!res.ok) {
        const why = res.reason === "unsubscribed" ? "This address has unsubscribed from our emails." : "The email could not be sent.";
        return NextResponse.json({ error: why }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "publish") {
      if (!review.submittedAt || !review.consentToPublish) {
        return NextResponse.json({ error: "Only reviews the parent allowed us to show can be published." }, { status: 400 });
      }
      if (!review.comment) return NextResponse.json({ error: "This review has no comment to show." }, { status: 400 });
    }
    const published = action === "publish";
    await prisma.parentReview.update({ where: { id }, data: { published, publishedAt: published ? new Date() : null } });
    revalidateTestimonialPages();
    await recordAuditLog({ actorId: user.id, action: published ? "PARENT_REVIEW_PUBLISHED" : "PARENT_REVIEW_UNPUBLISHED", resourceType: "ParentReview", resourceId: id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const user = await requirePermission("leads.manage");
    const { id } = await params;
    const review = await prisma.parentReview.delete({ where: { id } }).catch(() => null);
    if (!review) return NextResponse.json({ error: "Review not found." }, { status: 404 });
    if (review.published) revalidateTestimonialPages();
    await recordAuditLog({ actorId: user.id, action: "PARENT_REVIEW_DELETED", resourceType: "ParentReview", resourceId: id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
