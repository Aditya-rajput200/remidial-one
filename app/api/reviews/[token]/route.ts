import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { revalidateTestimonialPages } from "@/lib/reviews/reviews.server";

type Ctx = { params: Promise<{ token: string }> };

const schema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1500).optional().default(""),
  displayName: z.string().trim().max(60).optional().default(""),
  city: z.string().trim().max(60).optional().default(""),
  consentToPublish: z.boolean().default(false),
});

/**
 * A family submits (or edits) its review through its private link. An edit
 * (including withdrawing consent) unpublishes it until staff publish again.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { token } = await params;
    if (!checkRateLimit(`review:${token}`, 10, 10 * 60_000)) {
      return NextResponse.json({ error: "Too many attempts. Please try again in a few minutes." }, { status: 429 });
    }
    const review = await prisma.parentReview.findUnique({ where: { token }, select: { id: true, published: true } });
    if (!review) return NextResponse.json({ error: "This review link isn't valid." }, { status: 404 });
    const body = schema.parse(await request.json());
    await prisma.parentReview.update({
      where: { id: review.id },
      data: {
        rating: body.rating,
        comment: body.comment || null,
        displayName: body.displayName || null,
        city: body.city || null,
        consentToPublish: body.consentToPublish,
        submittedAt: new Date(),
        // Any edit takes it off the website until staff check it again.
        published: false,
        publishedAt: null,
      },
    });
    if (review.published) revalidateTestimonialPages();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
