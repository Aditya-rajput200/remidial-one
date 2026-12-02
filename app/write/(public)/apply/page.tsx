import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Ban, Clock, XCircle } from "lucide-react";
import { WriterProfileForm } from "@/components/writer/WriterProfileForm";
import { getWriterContext } from "@/lib/writers/auth";

export const metadata: Metadata = {
  title: "Apply to write · Remedial One",
  robots: { index: false, follow: false },
};

export default async function WriterApplyPage() {
  const ctx = await getWriterContext();
  if (!ctx) redirect("/write");
  const { user, profile } = ctx;
  if (profile?.status === "APPROVED") redirect("/write/dashboard");

  const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {profile ? "Your writer application" : `Welcome, ${user.name.split(" ")[0]}! Tell us about yourself`}
        </h1>
        <p className="mt-3 text-muted">
          Signed in as <span className="font-medium text-ink">{user.email}</span>. Your profile becomes your public
          author bio, so the more real experience it shows, the more readers (and search engines) trust your articles.
        </p>
      </div>

      {profile?.status === "PENDING" ? (
        <div className="mb-8 flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-ink">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
          <div>
            <p className="font-semibold">Application under review</p>
            <p className="mt-1 text-ink/80">
              Submitted {fmt(profile.updatedAt)}. We&apos;ll email you as soon as an editor has reviewed it. You can
              keep improving your profile below in the meantime.
            </p>
          </div>
        </div>
      ) : null}
      {profile?.status === "REJECTED" ? (
        <div className="mb-8 flex gap-3 rounded-2xl border border-error/30 bg-error/5 p-5 text-sm text-ink">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden />
          <div>
            <p className="font-semibold">Not approved yet</p>
            {profile.reviewNote ? <p className="mt-1 text-ink/80">Editor&apos;s note: {profile.reviewNote}</p> : null}
            <p className="mt-1 text-ink/80">Update your profile below and re-submit — it goes straight back to the review queue.</p>
          </div>
        </div>
      ) : null}

      {profile?.status === "SUSPENDED" ? (
        <div className="flex gap-3 rounded-2xl border border-error/30 bg-error/5 p-5 text-sm text-ink">
          <Ban className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden />
          <div>
            <p className="font-semibold">Your writer account is suspended</p>
            {profile.reviewNote ? <p className="mt-1 text-ink/80">{profile.reviewNote}</p> : null}
            <p className="mt-1 text-ink/80">Contact us if you think this is a mistake.</p>
          </div>
        </div>
      ) : (
        <WriterProfileForm
          mode="apply"
          account={{ name: user.name, avatarUrl: user.avatarUrl }}
          initial={
            profile
              ? {
                  displayName: profile.displayName,
                  headline: profile.headline,
                  bio: profile.bio,
                  avatarUrl: profile.avatarUrl,
                  jobTitle: profile.jobTitle,
                  organization: profile.organization,
                  location: profile.location,
                  yearsExperience: profile.yearsExperience,
                  expertise: profile.expertise,
                  credentials: profile.credentials,
                  websiteUrl: profile.websiteUrl,
                  linkedinUrl: profile.linkedinUrl,
                  twitterUrl: profile.twitterUrl,
                  youtubeUrl: profile.youtubeUrl,
                  instagramUrl: profile.instagramUrl,
                  motivation: profile.motivation,
                  sampleWorkUrl: profile.sampleWorkUrl,
                }
              : null
          }
        />
      )}
    </div>
  );
}
