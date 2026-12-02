import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Award, BriefcaseBusiness, ExternalLink, FileText, MapPin } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { JsonLd } from "@/components/ui/JsonLd";
import { BlogPostCard } from "@/components/ui/BlogPostCard";
import { AuthorAvatar } from "@/components/blog/AuthorBox";
import { prisma } from "@/lib/db/prisma";
import { buildMetadata, profilePageJsonLd } from "@/lib/seo";
import { BYLINE_AUTHOR_SELECT, bylineToPerson, writerProfileToByline } from "@/lib/blog/byline";
import { getAuthorPosts } from "@/lib/blog/listing";

export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

async function getWriter(slug: string) {
  return prisma.writerProfile.findFirst({
    where: { slug, status: "APPROVED" },
    select: { ...BYLINE_AUTHOR_SELECT.writerProfile.select, userId: true, updatedAt: true, user: { select: { avatarUrl: true } } },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const writer = await getWriter(slug);
  const path = `/blog/authors/${slug}`;
  if (!writer) return buildMetadata({ title: "Author not found", description: "", path, noIndex: true });

  const postCount = await prisma.blogPost.count({ where: { authorId: writer.userId, status: "PUBLISHED" } });
  return buildMetadata({
    title: `${writer.displayName} — ${writer.headline}`,
    description: writer.bio.length > 155 ? `${writer.bio.slice(0, 152).trimEnd()}…` : writer.bio,
    path,
    // An author page with nothing published yet is thin — keep it out of the index until it has work on it.
    noIndex: postCount === 0,
  });
}

export default async function AuthorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const writer = await getWriter(slug);
  if (!writer) notFound();

  const path = `/blog/authors/${slug}`;
  const byline = writerProfileToByline(writer, writer.user.avatarUrl);
  const posts = await getAuthorPosts(writer.userId);

  return (
    <>
      <JsonLd
        data={profilePageJsonLd({ path, person: bylineToPerson(byline), dateModified: writer.updatedAt.toISOString() })}
      />
      <Section className="pt-10 sm:pt-14">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: byline.name, path }]} />

        <header className="mt-8 grid gap-8 rounded-3xl border border-border bg-white p-6 shadow-card sm:p-10 lg:grid-cols-[auto_minmax(0,1fr)]">
          <AuthorAvatar byline={byline} size="lg" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime-ink">Author</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{byline.name}</h1>
            <p className="mt-2 text-base font-medium text-muted">{byline.headline}</p>

            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink/80">
              {byline.jobTitle || byline.organization ? (
                <li className="inline-flex items-center gap-1.5">
                  <BriefcaseBusiness className="h-4 w-4 text-muted-2" aria-hidden />
                  {[byline.jobTitle, byline.organization].filter(Boolean).join(" at ")}
                </li>
              ) : null}
              {byline.yearsExperience ? (
                <li className="inline-flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-muted-2" aria-hidden />
                  {byline.yearsExperience}+ years experience
                </li>
              ) : null}
              {byline.location ? (
                <li className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-muted-2" aria-hidden />
                  {byline.location}
                </li>
              ) : null}
              <li className="inline-flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-muted-2" aria-hidden />
                {posts.length} {posts.length === 1 ? "article" : "articles"}
              </li>
            </ul>

            <p className="mt-6 max-w-3xl whitespace-pre-line text-[15px] leading-relaxed text-ink/80">{byline.bio}</p>

            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              {byline.credentials.length ? (
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-2">Qualifications</h2>
                  <ul className="mt-2 flex flex-col gap-1 text-sm text-ink/80">
                    {byline.credentials.map((c) => (
                      <li key={c} className="flex gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lime-ink" aria-hidden />
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {byline.expertise.length ? (
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-2">Writes about</h2>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {byline.expertise.map((e) => (
                      <span key={e} className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink/80">
                        {e}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {byline.links.length ? (
              <div className="mt-6 flex flex-wrap gap-2">
                {byline.links.map((l) => (
                  <a
                    key={l.href}
                    href={l.href}
                    target="_blank"
                    rel="noopener noreferrer me"
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-sm font-medium text-ink hover:border-ink/40"
                  >
                    {l.label}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </header>

        <section aria-labelledby="author-posts" className="mt-14">
          <h2 id="author-posts" className="text-2xl font-semibold tracking-tight text-ink">
            Articles by {byline.name.split(" ")[0]}
          </h2>
          {posts.length ? (
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((p) => (
                <BlogPostCard key={p.slug} post={p} />
              ))}
            </div>
          ) : (
            <p className="mt-4 text-muted">No published articles yet — check back soon.</p>
          )}
        </section>
      </Section>
    </>
  );
}
