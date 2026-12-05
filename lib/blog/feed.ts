import { BLOG_FEED_URL, SITE_NAME, SITE_URL } from "@/lib/seo";

// RSS 2.0 feed of published blog posts (served at /blog/feed.xml). Lets
// Chrome's "Follow" and Google Discover's Following feed subscribe to the
// blog, and gives crawlers a fast list of fresh posts. Each item carries a
// 1200px-wide image (<media:content>), which Discover needs for a large card.
// Pure renderer — the route loads the posts; unit-tested.

export { BLOG_FEED_URL };
export const BLOG_FEED_TITLE = `${SITE_NAME} Blog`;
export const BLOG_FEED_LIMIT = 50;

export type FeedItem = {
  title: string;
  slug: string;
  excerpt: string;
  authorName: string;
  category: string | null;
  tags: string[];
  publishedAt: Date;
  /** Last material text change (contentUpdatedAt) — not every save. Drives <lastBuildDate>. */
  modifiedAt: Date;
  image: { url: string; width: number; height: number };
};

// XML 1.0 forbids most control characters; strip them so one bad paste can't
// break the whole feed.
const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function renderItem(item: FeedItem): string {
  const url = `${SITE_URL}/blog/${encodeURIComponent(item.slug)}`;
  const categories = [item.category, ...item.tags].filter((c): c is string => Boolean(c?.trim()));
  return [
    "<item>",
    `<title>${esc(item.title)}</title>`,
    `<link>${esc(url)}</link>`,
    `<guid isPermaLink="true">${esc(url)}</guid>`,
    `<description>${esc(item.excerpt)}</description>`,
    `<dc:creator>${esc(item.authorName)}</dc:creator>`,
    ...[...new Set(categories)].map((c) => `<category>${esc(c)}</category>`),
    `<pubDate>${item.publishedAt.toUTCString()}</pubDate>`,
    `<media:content url="${esc(item.image.url)}" medium="image" width="${item.image.width}" height="${item.image.height}"/>`,
    `<media:thumbnail url="${esc(item.image.url)}" width="${item.image.width}" height="${item.image.height}"/>`,
    "</item>",
  ].join("");
}

export function renderBlogFeed(items: FeedItem[], now: Date = new Date()): string {
  const lastBuild = items.reduce((max, i) => (i.modifiedAt > max ? i.modifiedAt : max), items[0]?.modifiedAt ?? now);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">',
    "<channel>",
    `<title>${esc(BLOG_FEED_TITLE)}</title>`,
    `<link>${SITE_URL}/blog</link>`,
    `<description>${esc("Study plans, exam preparation and learning-gap advice for Class 3–12 students and parents, from 1-to-1 mentors.")}</description>`,
    "<language>en-IN</language>",
    `<atom:link href="${BLOG_FEED_URL}" rel="self" type="application/rss+xml"/>`,
    `<image><url>${SITE_URL}/web-app-manifest-512x512.png</url><title>${esc(BLOG_FEED_TITLE)}</title><link>${SITE_URL}/blog</link></image>`,
    `<lastBuildDate>${lastBuild.toUTCString()}</lastBuildDate>`,
    "<ttl>60</ttl>",
    ...items.map(renderItem),
    "</channel>",
    "</rss>",
  ].join("");
}
