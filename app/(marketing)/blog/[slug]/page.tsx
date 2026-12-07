import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CalendarDays, Clock, Eye, RefreshCw, ShieldCheck } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { JsonLd } from "@/components/ui/JsonLd";
import { BlogPostCard } from "@/components/ui/BlogPostCard";
import { BlogDemoForm } from "@/components/forms/BlogDemoForm";
import { BlogDemoJumpCta } from "@/components/blog/BlogDemoJumpCta";
import { AuthorAvatar, AuthorBox } from "@/components/blog/AuthorBox";
import { ArticleToc } from "@/components/blog/ArticleToc";
import { EditorialNote } from "@/components/blog/EditorialNote";
import { BlogVideo } from "@/components/blog/BlogVideo";
import { BlogViewTracker } from "@/components/blog/BlogViewTracker";
import { prisma } from "@/lib/db/prisma";
import { buildMetadata, articleJsonLd, faqJsonLd, howToJsonLd } from "@/lib/seo";
import { BYLINE_AUTHOR_SELECT, bylineToPerson, resolveByline, writerProfileToByline } from "@/lib/blog/byline";
import { addHeadingAnchors } from "@/lib/blog/headings";
import { getRelatedPosts } from "@/lib/blog/listing";
import { contentModifiedAt } from "@/lib/blog/contentUpdate";
import { COVER_RATIOS, blogCoverImageUrl, blogCoverImageUrls } from "@/lib/blog/coverImages";
import { blogVideoEmbedUrl, blogVideoThumbnailUrl, parseBlogVideoUrl } from "@/lib/blog/video";
import { extractHowToSteps, extractVisibleFaqs, labelQuestionHeadingAnswers, normalizeFaqPairs } from "@/lib/blog/aeo";

export const revalidate = 60;

// The newest published posts are prerendered at build so the first visitor
// (and Googlebot) after a deploy gets cached HTML — rendering a post on demand
// took 3–9 s cold. Older posts still render once on first request and are then
// cached. Returning a list (even empty) also keeps <title>/canonical in <head>.
// If the database can't be reached at build time, nothing is prerendered.
const PRERENDER_POSTS = 100;

export async function generateStaticParams() {
  try {
    const posts = await prisma.blogPost.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      take: PRERENDER_POSTS,
      select: { slug: true },
    });
    return posts.map((p) => ({ slug: p.slug }));
  } catch {
    return [];
  }
}

// Edits within a day of publishing are just launch polish — don't show
// "Updated" for those.
const MEANINGFUL_UPDATE_MS = 24 * 60 * 60 * 1000;

async function getPost(slug: string) {
  return prisma.blogPost.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: {
      author: { select: { id: true, ...BYLINE_AUTHOR_SELECT } },
      reviewedBy: { select: { name: true, avatarUrl: true, writerProfile: { select: BYLINE_AUTHOR_SELECT.writerProfile.select } } },
      // Present => this post came from the AI pipeline; byline it to the
      // named editorial author instead of the approving admin User.
      aiDraft: { select: { id: true } },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return buildMetadata({ title: "Post not found", description: "", path: `/blog/${slug}`, noIndex: true });

  const byline = resolveByline(post);
  const metadata = buildMetadata({
    title: post.seoTitle || post.title,
    description: post.seoDescription || post.excerpt,
    path: `/blog/${post.slug}`,
    ogType: "article",
    // The post's own cover cropped to 1200x675 (or a branded title card when
    // there's no cover) — what Google Discover and social shares pick up.
    image: { url: blogCoverImageUrl(post.slug, "16x9", post.updatedAt), alt: post.title, ...COVER_RATIOS["16x9"] },
  });
  return {
    ...metadata,
    authors: [{ name: byline.name, ...(byline.path ? { url: byline.path } : {}) }],
    // og/twitter title = the human headline (what Discover cards and shares
    // show); <title> keeps the keyword-led SEO title. Site name is carried by
    // og:site_name, so no " | Remedial One" suffix here.
    openGraph: {
      ...metadata.openGraph,
      title: post.title,
      type: "article",
      publishedTime: (post.publishedAt ?? post.createdAt).toISOString(),
      modifiedTime: contentModifiedAt(post).toISOString(),
      authors: [byline.name],
      section: post.category ?? undefined,
      tags: post.tags,
    },
    twitter: { ...metadata.twitter, title: post.title },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  const wordCount = post.content.replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  const readTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const publishedAt = post.publishedAt ?? post.createdAt;
  // contentUpdatedAt moves only on material text edits (lib/blog/contentUpdate.ts);
  // updatedAt also moves on tag/cover/SEO tweaks, so it only versions the og image URLs.
  const modifiedAt = contentModifiedAt(post);
  const wasUpdated = modifiedAt.getTime() - publishedAt.getTime() > MEANINGFUL_UPDATE_MS;
  const fmt = (d: Date) => d.toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" });

  const byline = resolveByline(post);
  const reviewer =
    post.reviewedBy && post.reviewedAt
      ? post.reviewedBy.writerProfile
        ? writerProfileToByline(post.reviewedBy.writerProfile, post.reviewedBy.avatarUrl)
        : { name: post.reviewedBy.name, path: null as string | null }
      : null;

  const { html: anchoredHtml, toc } = addHeadingAnchors(post.content);
  const html = labelQuestionHeadingAnswers(anchoredHtml);
  const blogVideo = post.videoUrl ? parseBlogVideoUrl(post.videoUrl) : null;
  const videoThumbnail = blogVideo ? post.videoThumbnailUrl || blogVideoThumbnailUrl(blogVideo) || post.coverImageUrl || null : null;
  const contentFaqs = extractVisibleFaqs(anchoredHtml);
  const storedFaqs = normalizeFaqPairs(post.faqSchema);
  const faqPairs = contentFaqs.length >= 2 ? contentFaqs : storedFaqs;
  const renderFaqSection = contentFaqs.length < 2 && storedFaqs.length > 0;
  const howToSteps = extractHowToSteps(anchoredHtml, post.title);

  const [related, authorPostCount] = await Promise.all([
    getRelatedPosts({ id: post.id, category: post.category }),
    byline.path ? prisma.blogPost.count({ where: { authorId: post.author.id, status: "PUBLISHED" } }) : Promise.resolve(0),
  ]);

  // Populated only for posts from the AI blog pipeline (see AiBlogDraft) —
  // a {question, answer}[] surfaced as FAQPage structured data.
  return (
    <>
      <JsonLd
        data={articleJsonLd({
          title: post.title,
          description: post.excerpt,
          path: `/blog/${post.slug}`,
          authorName: byline.name,
          author: bylineToPerson(byline),
          reviewer: reviewer ? { name: reviewer.name, path: reviewer.path } : null,
          publishedAt: publishedAt.toISOString(),
          updatedAt: modifiedAt.toISOString(),
          imageUrls: blogCoverImageUrls(post.slug, post.updatedAt),
          section: post.category,
          keywords: post.tags,
          wordCount,
        })}
      />
      {blogVideo ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "VideoObject",
            name: post.title,
            description: post.videoSummary || post.excerpt,
            embedUrl: blogVideoEmbedUrl(blogVideo),
            thumbnailUrl: videoThumbnail || blogCoverImageUrl(post.slug, "16x9", post.updatedAt),
            isFamilyFriendly: true,
          }}
        />
      ) : null}
      {faqPairs.length >= 2 ? <JsonLd data={faqJsonLd(faqPairs)} /> : null}
      {howToSteps ? (
        <JsonLd data={howToJsonLd({ name: post.title, description: post.excerpt, path: `/blog/${post.slug}`, steps: howToSteps })} />
      ) : null}
      <BlogViewTracker slug={post.slug} />
      <Section className="pt-10 sm:pt-14">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: post.title, path: `/blog/${post.slug}` }]} />
        <div className="mt-6 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.82fr)] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_minmax(390px,0.72fr)]">
          <aside className="order-2 flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:h-[calc(100dvh-2rem)]">
            <div className="mb-4 px-1 lg:shrink-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime-ink">Free counselling call</p>
              <h2 className="mt-2 text-xl font-semibold tracking-tight text-ink">Find your child&apos;s learning gaps</h2>
              <p className="mt-2 text-xs text-muted">Every mentor passes an interview and a scored teaching demo before they teach.</p>
            </div>
            <BlogDemoForm />
            {blogVideo ? (
              <BlogVideo
                video={blogVideo}
                title={post.title}
                summary={post.videoSummary}
                thumbnailUrl={videoThumbnail}
              />
            ) : null}
          </aside>

          <article className="order-1 min-w-0">
            <header className="flex flex-col gap-5">
              {post.category ? <Badge tone="lime">{post.category}</Badge> : null}
              <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
                {post.title}
              </h1>
              <section aria-label="Quick answer" className="rounded-2xl border border-lime-ink/15 bg-lime-soft/50 px-4 py-3.5 sm:px-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-lime-ink">Quick answer</p>
                <p className="mt-1.5 text-base leading-relaxed text-ink sm:text-lg">{post.excerpt}</p>
              </section>

              <div className="flex flex-col gap-4 border-t border-border pt-5">
                <div className="flex items-center gap-3">
                  <AuthorAvatar byline={byline} size="sm" />
                  <div className="flex min-w-0 flex-col">
                    <span className="text-sm font-medium text-ink">
                      By{" "}
                      {byline.path ? (
                        <Link href={byline.path} rel="author" className="underline-offset-4 hover:underline">
                          {byline.name}
                        </Link>
                      ) : (
                        byline.name
                      )}
                    </span>
                    {byline.headline ? <span className="truncate text-xs text-muted-2">{byline.headline}</span> : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                    Published <time dateTime={publishedAt.toISOString()}>{fmt(publishedAt)}</time>
                  </span>
                  {wasUpdated ? (
                    <span className="inline-flex items-center gap-1.5">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                      Updated <time dateTime={modifiedAt.toISOString()}>{fmt(modifiedAt)}</time>
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" aria-hidden />
                    {readTimeMinutes} min read
                  </span>
                  <span className="inline-flex items-center gap-1.5" aria-label={`${post.viewCount.toLocaleString()} views`}>
                    <Eye className="h-3.5 w-3.5" aria-hidden />
                    {post.viewCount.toLocaleString()} views
                  </span>
                  {reviewer ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-lime-soft px-2.5 py-1 font-medium text-ink">
                      <ShieldCheck className="h-3.5 w-3.5 text-lime-ink" aria-hidden />
                      Reviewed by{" "}
                      {reviewer.path ? (
                        <Link href={reviewer.path} className="underline-offset-4 hover:underline">
                          {reviewer.name}
                        </Link>
                      ) : (
                        reviewer.name
                      )}
                    </span>
                  ) : null}
                </div>
              </div>
            </header>

            {post.coverImageUrl ? (
              <div className="relative mt-8 aspect-[16/9] w-full overflow-hidden rounded-3xl bg-surface">
                <Image src={post.coverImageUrl} alt={post.title} fill className="object-cover" priority />
              </div>
            ) : null}

            <ArticleToc items={toc} />

            <div className="prose-blog mt-8 max-w-none" dangerouslySetInnerHTML={{ __html: html }} />
            {renderFaqSection ? (
              <section aria-labelledby="blog-faqs" className="mt-10 border-t border-border pt-8">
                <h2 id="blog-faqs" className="text-2xl font-semibold tracking-tight text-ink">Frequently Asked Questions</h2>
                <div className="mt-5 flex flex-col gap-5">
                  {faqPairs.map((faq) => (
                    <div key={faq.question}>
                      <h3 className="text-base font-semibold text-ink">{faq.question}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted"><strong className="text-ink">Short answer: </strong>{faq.answer}</p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
            {post.tags.length > 0 ? (
              <div className="mt-10 flex flex-wrap gap-2 border-t border-border pt-6">
                {post.tags.map((tag) => (
                  <Badge key={tag} tone="outline">
                    {tag}
                  </Badge>
                ))}
              </div>
            ) : null}

            <EditorialNote
              authorName={byline.name}
              authorKind={byline.kind}
              reviewerName={reviewer?.name ?? null}
              reviewedAt={post.reviewedAt}
              updatedAt={wasUpdated ? modifiedAt : null}
            />

            <AuthorBox byline={byline} postCount={authorPostCount} />
          </article>
        </div>

        {related.length > 0 ? (
          <section aria-labelledby="related-posts" className="mt-16 border-t border-border pt-12">
            <h2 id="related-posts" className="text-2xl font-semibold tracking-tight text-ink">
              Keep reading
            </h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => (
                <BlogPostCard key={p.slug} post={p} />
              ))}
            </div>
          </section>
        ) : null}
      </Section>
      <BlogDemoJumpCta />
    </>
  );
}
