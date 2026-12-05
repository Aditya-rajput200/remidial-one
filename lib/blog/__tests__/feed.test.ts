import { describe, expect, it } from "vitest";
import { BLOG_FEED_URL, renderBlogFeed, type FeedItem } from "@/lib/blog/feed";

const item = (over: Partial<FeedItem> = {}): FeedItem => ({
  title: "Maths & Science: <the> \"plan\"",
  slug: "class-10-plan",
  excerpt: "Three weeks.\u0007 Ready?",
  authorName: "Aditya Singh",
  category: "Education",
  tags: ["CBSE", "Education"],
  publishedAt: new Date("2026-12-01T10:00:00Z"),
  modifiedAt: new Date("2026-12-03T10:00:00Z"),
  image: { url: "https://www.remedial-one.in/og/blog/class-10-plan/16x9?v=a&b", width: 1200, height: 675 },
  ...over,
});

describe("renderBlogFeed", () => {
  const xml = renderBlogFeed([item(), item({ slug: "older", modifiedAt: new Date("2026-11-01T00:00:00Z") })]);

  it("declares RSS 2.0 with a self link", () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"')).toBe(true);
    expect(xml).toContain(`<atom:link href="${BLOG_FEED_URL}" rel="self" type="application/rss+xml"/>`);
  });

  it("escapes text and strips control characters", () => {
    expect(xml).toContain("<title>Maths &amp; Science: &lt;the&gt; &quot;plan&quot;</title>");
    expect(xml).toContain("<description>Three weeks. Ready?</description>");
    expect(xml).not.toContain("\u0007");
  });

  it("gives each item a permalink, author, date, deduped categories and a large image", () => {
    expect(xml).toContain('<guid isPermaLink="true">https://www.remedial-one.in/blog/class-10-plan</guid>');
    expect(xml).toContain("<dc:creator>Aditya Singh</dc:creator>");
    expect(xml).toContain("<pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>");
    expect(xml.match(/<category>Education<\/category>/g)?.length).toBe(2); // once per item
    expect(xml).toContain('<media:content url="https://www.remedial-one.in/og/blog/class-10-plan/16x9?v=a&amp;b" medium="image" width="1200" height="675"/>');
  });

  it("uses the latest material change as lastBuildDate", () => {
    expect(xml).toContain("<lastBuildDate>Thu, 03 Dec 2026 10:00:00 GMT</lastBuildDate>");
  });

  it("renders an empty but valid channel", () => {
    const empty = renderBlogFeed([], new Date("2026-12-05T00:00:00Z"));
    expect(empty).toContain("<lastBuildDate>Sat, 05 Dec 2026 00:00:00 GMT</lastBuildDate>");
    expect(empty).not.toContain("<item>");
  });
});
