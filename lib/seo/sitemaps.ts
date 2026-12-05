import "server-only";
import { prisma } from "@/lib/db/prisma";
import { SITE_URL } from "@/lib/seo";
import { sitemapEntries, type SitemapGroup } from "@/lib/seo/inventory";
import { isRedirectedPath } from "@/lib/seo/redirects";
import { contentModifiedAt } from "@/lib/blog/contentUpdate";
import { activeRedirectSources } from "@/lib/seo/urlRedirects";

// Split sitemaps, one per page family, behind a sitemap index at /sitemap.xml.
// Splitting matters for the plan's batch-publishing gate: Search Console
// reports "submitted vs indexed" per sitemap file, so each family's indexing
// rate can be read directly before the next batch is launched.

export type SitemapFile = SitemapGroup | "blog";

export const SITEMAP_FILES: SitemapFile[] = ["pages", "tuition", "learn", "skills", "mentors", "blog"];

export type SitemapUrl = { loc: string; lastmod: string; priority?: number };

export async function sitemapUrls(file: SitemapFile): Promise<SitemapUrl[]> {
  // A URL with a runtime redirect (/admin/redirects) must never be listed.
  const redirected = await activeRedirectSources();
  const urls = await collectSitemapUrls(file);
  return urls.filter((u) => !redirected.has(u.loc.replace(SITE_URL, "") || "/"));
}

async function collectSitemapUrls(file: SitemapFile): Promise<SitemapUrl[]> {
  if (file === "blog") {
    const posts = await prisma.blogPost.findMany({
      where: { status: "PUBLISHED" },
      // lastmod = last material text change, not every save (honest freshness).
      select: { slug: true, contentUpdatedAt: true, publishedAt: true, createdAt: true },
      orderBy: { publishedAt: "desc" },
    });
    // Author pages (E-E-A-T) — only approved writers with at least one live post.
    const authors = await prisma.writerProfile.findMany({
      where: { status: "APPROVED", user: { blogPostsAuthored: { some: { status: "PUBLISHED" } } } },
      select: { slug: true, updatedAt: true },
    });
    return [
      ...posts
        .filter((p) => !isRedirectedPath(`/blog/${p.slug}`))
        .map((p) => ({ loc: `${SITE_URL}/blog/${p.slug}`, lastmod: contentModifiedAt(p).toISOString().slice(0, 10), priority: 0.5 })),
      ...authors.map((a) => ({
        loc: `${SITE_URL}/blog/authors/${a.slug}`,
        lastmod: a.updatedAt.toISOString().slice(0, 10),
        priority: 0.4,
      })),
    ];
  }
  return sitemapEntries(file).map((p) => ({
    loc: `${SITE_URL}${p.path === "/" ? "" : p.path}`,
    lastmod: p.lastModified,
    priority: p.sitemapPriority,
  }));
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function renderUrlset(urls: SitemapUrl[]): string {
  const body = urls
    .map(
      (u) =>
        `<url><loc>${esc(u.loc)}</loc><lastmod>${u.lastmod}</lastmod>${
          u.priority !== undefined ? `<priority>${u.priority.toFixed(1)}</priority>` : ""
        }</url>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`;
}

export function renderIndex(files: { file: SitemapFile; lastmod: string }[]): string {
  const body = files
    .map((f) => `<sitemap><loc>${SITE_URL}/sitemaps/${f.file}.xml</loc><lastmod>${f.lastmod}</lastmod></sitemap>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</sitemapindex>`;
}

export const XML_HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
};
