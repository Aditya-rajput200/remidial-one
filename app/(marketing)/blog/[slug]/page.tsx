import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Section } from "@/components/ui/Section";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { JsonLd } from "@/components/ui/JsonLd";
import { BlogDemoForm } from "@/components/forms/BlogDemoForm";
import { BlogDemoJumpCta } from "@/components/blog/BlogDemoJumpCta";
import { prisma } from "@/lib/db/prisma";
import { buildMetadata, articleJsonLd, faqJsonLd } from "@/lib/seo";
import { BLOG_AUTHOR } from "@/lib/content/blogAuthor";

export const revalidate = 60;

// Nothing is built ahead of time, but returning a list (even empty) makes each
// post render once and be cached: <title>/canonical go in <head>, not streamed.
export function generateStaticParams() {
  return [];
}

async function getPost(slug: string) {
  return prisma.blogPost.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: {
      author: { select: { name: true, avatarUrl: true } },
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

  return buildMetadata({
    title: post.seoTitle || post.title,
    description: post.seoDescription || post.excerpt,
    path: `/blog/${post.slug}`,
    ogType: "article",
  });
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  const wordCount = post.content.replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  const readTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const publishedAt = post.publishedAt ?? post.createdAt;

  const byline = post.aiDraft
    ? { name: BLOG_AUTHOR.name, avatarUrl: BLOG_AUTHOR.avatarUrl, title: BLOG_AUTHOR.title, bio: BLOG_AUTHOR.bio }
    : { name: post.author.name, avatarUrl: post.author.avatarUrl, title: null as string | null, bio: null as string | null };

  // Populated only for posts from the AI blog pipeline (see AiBlogDraft) —
  // a {question, answer}[] surfaced as FAQPage structured data.
  const faqPairs = Array.isArray(post.faqSchema)
    ? (post.faqSchema as { question?: unknown; answer?: unknown }[]).filter(
        (f): f is { question: string; answer: string } =>
          typeof f?.question === "string" && typeof f?.answer === "string",
      )
    : [];

  return (
    <>
      <JsonLd
        data={articleJsonLd({
          title: post.title,
          description: post.excerpt,
          path: `/blog/${post.slug}`,
          authorName: byline.name,
          authorTitle: byline.title,
          authorBio: byline.bio,
          publishedAt: publishedAt.toISOString(),
          updatedAt: post.updatedAt.toISOString(),
          imageUrl: post.coverImageUrl,
        })}
      />
      {faqPairs.length > 0 ? <JsonLd data={faqJsonLd(faqPairs)} /> : null}
      <Section className="pt-10 sm:pt-14">
        <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: post.title, path: `/blog/${post.slug}` }]} />
        <div className="mt-6 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.82fr)] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_minmax(390px,0.72fr)]">
          <aside className="order-2 lg:sticky lg:top-4 lg:flex lg:h-[calc(100dvh-2rem)] lg:flex-col">
            <div className="mb-4 px-1 lg:shrink-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime-ink">Free demo class</p>
              <h2 className="mt-2 text-xl font-semibold tracking-tight text-ink">Book your demo</h2>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                <span className="text-amber-500" aria-hidden>★</span>
                4.8/5 across 1200+ verified parent reviews
              </p>
            </div>
            <BlogDemoForm />
          </aside>

          <article className="order-1 min-w-0">
            <div className="flex flex-col gap-5">
              {post.category ? <Badge tone="lime">{post.category}</Badge> : null}
              <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
                {post.title}
              </h1>
              <p className="text-base leading-relaxed text-muted sm:text-lg">{post.excerpt}</p>
              <div className="flex items-center gap-3 border-t border-border pt-5">
                <Avatar src={byline.avatarUrl} alt={byline.name} size="sm" />
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-ink">
                    {byline.name}
                    {byline.title ? <span className="font-normal text-muted-2"> · {byline.title}</span> : null}
                  </span>
                  <span className="text-xs text-muted-2">
                    {publishedAt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                    {" · "}
                    {readTimeMinutes} min read
                  </span>
                </div>
              </div>
            </div>

            {post.coverImageUrl ? (
              <div className="relative mt-8 aspect-[16/9] w-full overflow-hidden rounded-3xl bg-surface">
                <Image src={post.coverImageUrl} alt="" fill className="object-cover" priority />
              </div>
            ) : null}

            <div className="prose-blog mt-8 max-w-none" dangerouslySetInnerHTML={{ __html: post.content }} />
            {post.tags.length > 0 ? (
              <div className="mt-10 flex flex-wrap gap-2 border-t border-border pt-6">
                {post.tags.map((tag) => (
                  <Badge key={tag} tone="outline">
                    {tag}
                  </Badge>
                ))}
              </div>
            ) : null}
          </article>
        </div>
      </Section>
      <BlogDemoJumpCta />
    </>
  );
}
