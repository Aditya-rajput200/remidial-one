import { BlogIndexView } from "@/components/blog/BlogIndexView";
import { BLOG_PAGE_SIZE, getBlogListing } from "@/lib/blog/listing";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Blog",
  description:
    "Practical guidance on remedial learning, closing learning gaps, study habits, and personalized 1-to-1 education from the Remedial One team.",
  path: "/blog",
});

export const revalidate = 60;

export default async function BlogIndexPage() {
  const { posts, total } = await getBlogListing(1);
  return <BlogIndexView posts={posts} total={total} page={1} pageSize={BLOG_PAGE_SIZE} />;
}
