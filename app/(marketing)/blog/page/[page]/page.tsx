import { notFound, permanentRedirect } from "next/navigation";
import { BlogIndexView } from "@/components/blog/BlogIndexView";
import { BLOG_PAGE_SIZE, getBlogListing } from "@/lib/blog/listing";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

function parsePage(value: string): number {
  if (!/^[1-9]\d{0,3}$/.test(value)) notFound();
  const page = Number(value);
  if (page === 1) permanentRedirect("/blog");
  return page;
}

export async function generateMetadata({ params }: { params: Promise<{ page: string }> }) {
  const page = parsePage((await params).page);
  return buildMetadata({
    title: `Blog — Page ${page}`,
    description: `Page ${page} of Remedial One articles on closing learning gaps, study habits and personalized 1-to-1 learning.`,
    path: `/blog/page/${page}`,
  });
}

export default async function BlogListingPage({ params }: { params: Promise<{ page: string }> }) {
  const page = parsePage((await params).page);
  const { posts, total } = await getBlogListing(page);
  if (posts.length === 0) notFound();
  return <BlogIndexView posts={posts} total={total} page={page} pageSize={BLOG_PAGE_SIZE} />;
}
