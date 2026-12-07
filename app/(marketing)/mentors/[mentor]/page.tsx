import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, GraduationCap, Languages, Play, UserRound } from "lucide-react";
import { prisma } from "@/lib/db/prisma";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { buildMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

function videoEmbedUrl(raw: string | null) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      const id = url.searchParams.get("v") ?? url.pathname.split("/").filter(Boolean).at(-1);
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (url.hostname === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (["vimeo.com", "www.vimeo.com"].includes(url.hostname)) {
      const id = url.pathname.split("/").filter(Boolean).find((part) => /^\d+$/.test(part));
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

function directVideoUrl(raw: string | null) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && /\.(mp4|webm|mov)$/i.test(url.pathname) ? raw : null;
  } catch {
    return null;
  }
}

export async function generateMetadata(props: PageProps<"/mentors/[mentor]">) {
  const { mentor: id } = await props.params;
  const mentor = await prisma.mentorProfile.findFirst({ where: { id, status: "ACTIVE", isPublicProfile: true }, select: { user: { select: { name: true } }, bio: true } });
  if (!mentor) return buildMetadata({ title: "Mentor profile", description: "Explore our verified mentors.", path: "/mentors", noIndex: true });
  return buildMetadata({
    title: `${mentor.user.name} | Mentor`,
    description: mentor.bio?.slice(0, 155) || `Meet ${mentor.user.name}, a verified Remedial One mentor.`,
    path: `/mentors/${id}`,
  });
}

export default async function MentorProfilePage(props: PageProps<"/mentors/[mentor]">) {
  const { mentor: id } = await props.params;
  const mentor = await prisma.mentorProfile.findFirst({
    where: { id, status: "ACTIVE", isPublicProfile: true },
    select: {
      id: true,
      bio: true,
      qualifications: true,
      teachingStyle: true,
      profileVideoUrl: true,
      yearsExperience: true,
      languages: true,
      user: { select: { name: true, avatarUrl: true } },
      subjects: { select: { name: true } },
      grades: { select: { name: true } },
    },
  });
  if (!mentor) notFound();

  const embedUrl = videoEmbedUrl(mentor.profileVideoUrl);
  const uploadedVideoUrl = directVideoUrl(mentor.profileVideoUrl);
  const specialties = mentor.subjects.map((subject) => subject.name);
  return (
    <>
      <Section className="pb-10 pt-10 sm:pt-14">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Mentors", path: "/mentors" }, { name: mentor.user.name, path: `/mentors/${id}` }]} />
        <div className="mt-8">
          <Button href="/mentors" variant="ghost" size="sm"><ArrowLeft className="mr-1 h-4 w-4" aria-hidden /> All mentors</Button>
        </div>
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_0.8fr] lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-forest">Verified mentor</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink sm:text-5xl">{mentor.user.name}</h1>
            {mentor.bio ? <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{mentor.bio}</p> : null}
            <div className="mt-6 flex flex-wrap gap-2">
              {specialties.map((subject) => <span key={subject} className="rounded-full bg-lime-50 px-3.5 py-1.5 text-sm font-medium text-forest">{subject}</span>)}
              {mentor.grades.map((grade) => <span key={grade.name} className="rounded-full border border-border px-3.5 py-1.5 text-sm text-muted">{grade.name}</span>)}
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button href="/contact" variant="primary-black" size="lg">Ask about lessons</Button>
              <Button href="/mentors" variant="secondary-outline" size="lg">Browse all mentors</Button>
            </div>
          </div>
          {embedUrl ? (
            <div className="overflow-hidden rounded-3xl border border-border bg-ink shadow-sm">
              <div className="aspect-video">
                <iframe src={embedUrl} title={`${mentor.user.name} introduction video`} className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
              </div>
            </div>
          ) : uploadedVideoUrl ? (
            <div className="overflow-hidden rounded-3xl border border-border bg-ink shadow-sm">
              <video src={uploadedVideoUrl} controls preload="metadata" className="aspect-video w-full" aria-label={`${mentor.user.name} introduction video`} />
            </div>
          ) : (
            <div className="relative flex min-h-64 items-center justify-center overflow-hidden rounded-3xl bg-brand-gradient p-8 text-center text-white sm:min-h-80">
              {mentor.user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mentor.user.avatarUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
              ) : <UserRound className="absolute h-52 w-52 text-white/10" strokeWidth={0.8} aria-hidden />}
              <div className="relative flex flex-col items-center">
                <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-white/40 bg-white/15"><Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden /></span>
                <span className="text-sm font-medium">Meet your mentor</span>
                <span className="mt-1 max-w-sm text-sm text-white/80">An introduction video will appear here when it’s added to this profile.</span>
              </div>
            </div>
          )}
        </div>
      </Section>

      <Section tone="surface">
        <div className="grid gap-5 lg:grid-cols-3">
          <article className="rounded-2xl border border-border bg-white p-6 sm:p-7 lg:col-span-2">
            <h2 className="text-2xl font-semibold tracking-tight text-ink">About {mentor.user.name.split(" ")[0]}</h2>
            {mentor.bio ? <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-muted">{mentor.bio}</p> : <p className="mt-4 text-sm text-muted">This mentor’s introduction is being prepared.</p>}
            {mentor.teachingStyle ? <><h3 className="mt-7 text-lg font-semibold text-ink">Teaching approach</h3><p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{mentor.teachingStyle}</p></> : null}
          </article>
          <aside className="rounded-2xl border border-border bg-white p-6 sm:p-7">
            <h2 className="text-xl font-semibold tracking-tight text-ink">At a glance</h2>
            <dl className="mt-5 flex flex-col gap-5">
              <div className="flex gap-3"><GraduationCap className="mt-0.5 h-5 w-5 shrink-0 text-forest" aria-hidden /><div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-2">Qualifications</dt><dd className="mt-1 text-sm text-ink">{mentor.qualifications || "Verified mentor"}</dd></div></div>
              {mentor.yearsExperience != null ? <div className="flex gap-3"><BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-forest" aria-hidden /><div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-2">Experience</dt><dd className="mt-1 text-sm text-ink">{mentor.yearsExperience} {mentor.yearsExperience === 1 ? "year" : "years"}</dd></div></div> : null}
              {mentor.languages.length ? <div className="flex gap-3"><Languages className="mt-0.5 h-5 w-5 shrink-0 text-forest" aria-hidden /><div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-2">Languages</dt><dd className="mt-1 text-sm text-ink">{mentor.languages.join(", ")}</dd></div></div> : null}
              {specialties.length ? <div className="flex gap-3"><BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-forest" aria-hidden /><div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-2">Subjects</dt><dd className="mt-1 text-sm text-ink">{specialties.join(", ")}</dd></div></div> : null}
            </dl>
          </aside>
        </div>
      </Section>
    </>
  );
}
