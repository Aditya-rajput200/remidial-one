import Link from "next/link";
import { ArrowRight, UsersRound } from "lucide-react";
import { prisma } from "@/lib/db/prisma";
import { Section } from "@/components/ui/Section";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { MentorCard } from "@/components/ui/MentorCard";
import { buildMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Meet Our Mentors",
  description: "Meet verified mentors and find one-to-one support that fits the way you learn.",
  path: "/mentors",
});

export default async function MentorsPage() {
  const mentors = await prisma.mentorProfile.findMany({
    where: { status: "ACTIVE", isPublicProfile: true },
    select: {
      id: true,
      bio: true,
      qualifications: true,
      yearsExperience: true,
      user: { select: { name: true, avatarUrl: true } },
      subjects: { select: { name: true } },
      grades: { select: { name: true } },
    },
    orderBy: [{ user: { name: "asc" } }],
  });

  return (
    <>
      <Section className="pb-10 pt-10 sm:pt-14">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Mentors", path: "/mentors" }]} />
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-forest">Your learning, with a guide</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink sm:text-5xl">Meet the mentors who make learning click.</h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">Explore our verified mentors, their subjects, and the way they help each learner build confidence.</p>
          </div>
          <Button href="/become-a-mentor" variant="secondary-outline" size="md">Become a mentor <ArrowRight className="ml-1 h-4 w-4" aria-hidden /></Button>
        </div>
      </Section>

      <Section tone="surface" className="pt-8 sm:pt-10">
        <div className="mb-6 flex items-center justify-between gap-4">
          <p className="text-sm text-muted">{mentors.length} {mentors.length === 1 ? "mentor" : "mentors"}</p>
          <span className="text-xs font-medium text-muted-2">Verified and ready to teach</span>
        </div>
        {mentors.length ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {mentors.map((mentor) => (
              <MentorCard key={mentor.id} mentor={{ ...mentor, name: mentor.user.name, avatarUrl: mentor.user.avatarUrl }} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={UsersRound}
            title="Mentor profiles are coming soon"
            description="Our team is preparing verified mentor profiles. Check back soon, or get in touch and we’ll help you find the right support."
            action={<Link href="/contact" className="text-sm font-semibold text-ink underline underline-offset-4">Talk to our team</Link>}
          />
        )}
      </Section>
    </>
  );
}
