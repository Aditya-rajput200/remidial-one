import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { getReviewSettings, isMissingReviewTable } from "@/lib/reviews/reviews.server";
import { defaultDisplayName, isGoogleReviewUrl } from "@/lib/reviews/shared";
import { ReviewForm } from "./ReviewForm";

// A family's private review page. Kept outside the marketing layout so the
// secret token never reaches page-view analytics, and never indexed.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Share your feedback",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ReviewPage(props: PageProps<"/review/[token]">) {
  const { token } = await props.params;
  const review = await prisma.parentReview
    .findUnique({
      where: { token },
      select: { parentName: true, studentName: true, stage: true, rating: true, comment: true, displayName: true, city: true, consentToPublish: true, submittedAt: true, published: true },
    })
    .catch((error) => {
      if (isMissingReviewTable(error)) return null;
      throw error;
    });
  if (!review) notFound();
  const settings = await getReviewSettings();
  const googleUrl = settings.googleReviewUrl && isGoogleReviewUrl(settings.googleReviewUrl) ? settings.googleReviewUrl : null;

  const about =
    review.stage === "AFTER_DEMO" ? `the demo class with ${review.studentName}` : review.stage === "FIRST_MONTH" ? `${review.studentName}'s first month` : `${review.studentName}'s classes`;

  return (
    <main className="min-h-screen bg-surface px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-xl">
        <p className="text-sm font-bold text-ink">
          Remedial <span className="text-lime-deep">One</span>
        </p>
        <div className="mt-6 rounded-3xl border border-border bg-white p-6 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">How was {about}?</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
            Hi {review.parentName.split(/\s+/)[0]}, honest feedback, good or bad, goes straight to our academic team. It takes about two minutes.
          </p>
          <ReviewForm
            token={token}
            googleUrl={googleUrl}
            published={review.published}
            initial={{
              rating: review.rating ?? 0,
              comment: review.comment ?? "",
              displayName: review.displayName ?? defaultDisplayName(review.parentName),
              city: review.city ?? "",
              consentToPublish: review.consentToPublish,
              submitted: Boolean(review.submittedAt),
            }}
          />
        </div>
        <p className="mt-6 text-center text-xs text-muted">This link is personal to your family. Please don&apos;t share it.</p>
      </div>
    </main>
  );
}
