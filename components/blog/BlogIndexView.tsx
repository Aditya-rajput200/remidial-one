import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { JsonLd } from "@/components/ui/JsonLd";
import { BlogListing } from "@/components/blog/BlogListing";
import { BlogPagination } from "@/components/blog/BlogPagination";
import type { BlogPostPreview } from "@/components/ui/BlogPostCard";
import { websiteJsonLd } from "@/lib/seo";

export function BlogIndexView({
  posts,
  total,
  page,
  pageSize,
}: {
  posts: BlogPostPreview[];
  total: number;
  page: number;
  pageSize: number;
}) {
  return (
    <>
      <JsonLd data={websiteJsonLd()} />
      <Section className="pb-10 pt-10 sm:pt-14">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Blog", path: "/blog" },
            ...(page > 1 ? [{ name: `Page ${page}`, path: `/blog/page/${page}` }] : []),
          ]}
        />
        <div className="mt-6">
          <SectionHeading
            as="h1"
            eyebrow="Blog"
            title={page > 1 ? `Notes on remedial learning, page ${page}.` : "Notes on remedial learning, done well."}
            description="Practical guidance on closing learning gaps, study habits, and personalized 1-to-1 education — for students, parents, and mentors."
          />
        </div>
      </Section>

      <Section tone="surface" className="pt-0">
        <BlogListing
          key={page}
          initialPosts={posts}
          initialTotal={total}
          pageSize={pageSize}
          pagination={<BlogPagination page={page} totalPages={Math.ceil(total / pageSize)} />}
        />
      </Section>
    </>
  );
}
