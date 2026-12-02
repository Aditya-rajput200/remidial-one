import { redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { WriterProfileForm } from "@/components/writer/WriterProfileForm";
import { getWriterContext } from "@/lib/writers/auth";

export default async function WriterProfilePage() {
  const ctx = await getWriterContext();
  if (!ctx?.profile) redirect("/write");
  const { user, profile } = ctx;

  return (
    <div>
      <PageHeader
        title="Author profile"
        description="Shown on your author page and at the end of every article. Changes go live immediately."
        action={
          <a
            href={`/blog/authors/${profile.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-ink/15 px-4 text-sm font-medium text-ink hover:border-ink/40"
          >
            View public page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        }
      />
      <WriterProfileForm
        mode="edit"
        account={{ name: user.name, avatarUrl: user.avatarUrl }}
        initial={{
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
        }}
      />
    </div>
  );
}
