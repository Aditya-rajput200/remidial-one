import "server-only";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { readSetting } from "@/lib/settings/appSettings";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/email/app-url";
import { parentReviewRequestEmail } from "@/lib/email/templates";
import { isSuppressedFor } from "@/lib/communication/suppression.server";
import { cityPages } from "@/lib/content/cities";
import type { ParentReviewStage } from "@/lib/generated/prisma/client";
import { DEFAULT_REVIEW_SETTINGS, REVIEW_SETTINGS_KEY, type ReviewSettings } from "@/lib/reviews/shared";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export async function getReviewSettings(): Promise<ReviewSettings> {
  const { value } = await readSetting<Partial<ReviewSettings>>(REVIEW_SETTINGS_KEY);
  return { ...DEFAULT_REVIEW_SETTINGS, ...(value ?? {}) };
}

export function newReviewToken(): string {
  return randomBytes(24).toString("base64url");
}

export function reviewLink(token: string): string {
  return appUrl(`/review/${token}`);
}

/** Missing table (migration 20261208160000_parent_reviews not applied yet). */
export function isMissingReviewTable(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : "";
  return code === "P2021" || /ParentReview.*does not exist|relation "ParentReview"/i.test(message);
}

/** Emails the review link. Skips addresses that unsubscribed from non-essential email. */
export async function sendReviewRequest(review: { id: string; token: string; email: string | null; parentName: string; studentName: string; stage: ParentReviewStage }) {
  if (!review.email) return { ok: false as const, reason: "no_email" };
  if (await isSuppressedFor(review.email, "MARKETING")) return { ok: false as const, reason: "unsubscribed" };
  const tpl = parentReviewRequestEmail({
    parentName: review.parentName,
    studentName: review.studentName,
    stage: review.stage,
    url: reviewLink(review.token),
  });
  const res = await sendEmail({ to: review.email, subject: tpl.subject, html: tpl.html });
  if (res.ok) await prisma.parentReview.update({ where: { id: review.id }, data: { emailSentAt: new Date() } });
  return res.ok ? { ok: true as const } : { ok: false as const, reason: res.reason };
}

/** Pages that show published testimonials; refreshed when one is published or withdrawn. */
export function revalidateTestimonialPages() {
  for (const p of ["/", "/online-tuition", ...cityPages.map((c) => `/online-tuition/${c.slug}`)]) revalidatePath(p);
}

export type Testimonial = { id: string; rating: number; comment: string; displayName: string; city: string | null; stage: ParentReviewStage; submittedAt: string };

/** Published, consented reviews for the website. Never throws: no table or no data renders nothing. */
export async function getPublishedTestimonials(limit = 6): Promise<Testimonial[]> {
  try {
    const rows = await prisma.parentReview.findMany({
      where: { published: true, consentToPublish: true, submittedAt: { not: null }, comment: { not: null }, rating: { not: null } },
      orderBy: { publishedAt: "desc" },
      take: limit,
      select: { id: true, rating: true, comment: true, displayName: true, city: true, stage: true, submittedAt: true, parentName: true },
    });
    return rows.map((r) => ({
      id: r.id,
      rating: r.rating ?? 0,
      comment: r.comment ?? "",
      displayName: r.displayName || r.parentName.split(/\s+/)[0],
      city: r.city,
      stage: r.stage,
      submittedAt: (r.submittedAt ?? new Date()).toISOString(),
    }));
  } catch (error) {
    if (!isMissingReviewTable(error)) console.error("[reviews] could not load testimonials", error);
    return [];
  }
}

/**
 * Creates and emails review requests for families who just finished a demo
 * or a first month of classes, if those switches are on in /admin/reviews.
 * Idempotent: the unique keys (demoClassId; studentId+stage) stop repeats.
 */
export async function runReviewRequestTick(now = new Date(), batch = 25) {
  const settings = await getReviewSettings();
  const out = { afterDemo: 0, firstMonth: 0, emailed: 0 };

  if (settings.autoAfterDemo) {
    const demos = await prisma.demoClass.findMany({
      where: {
        status: "COMPLETED",
        completedAt: { gte: new Date(now.getTime() - 7 * DAY), lte: new Date(now.getTime() - 2 * HOUR) },
        parentReview: null,
        lead: { email: { not: null }, parentReviews: { none: { stage: "AFTER_DEMO" } } },
      },
      take: batch,
      select: { id: true, lead: { select: { id: true, parentName: true, studentName: true, email: true, phone: true, city: true } } },
    });
    for (const d of demos) {
      const review = await prisma.parentReview
        .create({
          data: {
            token: newReviewToken(),
            stage: "AFTER_DEMO",
            leadId: d.lead.id,
            demoClassId: d.id,
            parentName: d.lead.parentName,
            studentName: d.lead.studentName,
            email: d.lead.email,
            phone: d.lead.phone,
            city: d.lead.city,
          },
        })
        .catch(() => null); // lost a race with another tick
      if (!review) continue;
      out.afterDemo++;
      if ((await sendReviewRequest(review)).ok) out.emailed++;
    }
  }

  if (settings.autoFirstMonth) {
    const firsts = await prisma.booking.groupBy({
      by: ["studentId"],
      where: { status: "COMPLETED", completedAt: { not: null } },
      _min: { completedAt: true },
      having: { completedAt: { _min: { gte: new Date(now.getTime() - 37 * DAY), lte: new Date(now.getTime() - 30 * DAY) } } },
    });
    const ids = firsts.map((f) => f.studentId);
    const students = ids.length
      ? await prisma.studentProfile.findMany({
          where: { id: { in: ids }, parentReviews: { none: { stage: "FIRST_MONTH" } } },
          take: batch,
          select: {
            id: true,
            user: { select: { name: true } },
            parentLinks: { where: { status: "APPROVED" }, take: 1, select: { parent: { select: { phone: true, city: true, user: { select: { name: true, email: true } } } } } },
          },
        })
      : [];
    for (const s of students) {
      const parent = s.parentLinks[0]?.parent;
      if (!parent?.user.email) continue;
      const review = await prisma.parentReview
        .create({
          data: {
            token: newReviewToken(),
            stage: "FIRST_MONTH",
            studentId: s.id,
            parentName: parent.user.name || "Parent",
            studentName: s.user.name || "your child",
            email: parent.user.email,
            phone: parent.phone,
            city: parent.city,
          },
        })
        .catch(() => null);
      if (!review) continue;
      out.firstMonth++;
      if ((await sendReviewRequest(review)).ok) out.emailed++;
    }
  }
  return out;
}
