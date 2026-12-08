import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { getReviewSettings, isMissingReviewTable, newReviewToken, reviewLink, sendReviewRequest } from "@/lib/reviews/reviews.server";

const createSchema = z.object({
  parentName: z.string().trim().min(1).max(120),
  studentName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  city: z.string().trim().max(60).optional().or(z.literal("")),
  sendEmail: z.boolean().default(false),
});

/** All review requests (newest first), settings and simple counts. */
export async function GET() {
  try {
    await requirePermission("leads.read");
    const settings = await getReviewSettings();
    try {
      const reviews = await prisma.parentReview.findMany({
        orderBy: { createdAt: "desc" },
        take: 300,
        select: {
          id: true, token: true, stage: true, parentName: true, studentName: true, email: true, phone: true, city: true,
          rating: true, comment: true, displayName: true, consentToPublish: true, submittedAt: true, emailSentAt: true,
          googleClickedAt: true, published: true, createdAt: true,
        },
      });
      return NextResponse.json({
        settings,
        storageReady: true,
        reviews: reviews.map(({ token, ...r }) => ({ ...r, link: reviewLink(token) })),
      });
    } catch (error) {
      if (isMissingReviewTable(error)) return NextResponse.json({ settings, storageReady: false, reviews: [] });
      throw error;
    }
  } catch (error) {
    return errorResponse(error);
  }
}

/** Creates a review link by hand (e.g. to send on WhatsApp), optionally emailing it. */
export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("leads.manage");
    const body = createSchema.parse(await request.json());
    const review = await prisma.parentReview.create({
      data: {
        token: newReviewToken(),
        stage: "MANUAL",
        parentName: body.parentName,
        studentName: body.studentName,
        email: body.email || null,
        phone: body.phone || null,
        city: body.city || null,
        createdById: user.id,
      },
    });
    const emailed = body.sendEmail && review.email ? await sendReviewRequest(review) : null;
    await recordAuditLog({ actorId: user.id, action: "PARENT_REVIEW_REQUESTED", resourceType: "ParentReview", resourceId: review.id, metadata: { emailed: emailed?.ok ?? false } });
    return NextResponse.json({ id: review.id, link: reviewLink(review.token), emailed }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
