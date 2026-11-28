import { SITEMAP_FILES, sitemapUrls, renderIndex, XML_HEADERS } from "@/lib/seo/sitemaps";

// Sitemap INDEX at the URL Search Console already has on file (/sitemap.xml),
// pointing at one sitemap per page family (/sitemaps/{family}.xml). Replaces
// the previous single app/sitemap.ts. Empty families are omitted.
export const revalidate = 3600;

export async function GET() {
  const files = await Promise.all(
    SITEMAP_FILES.map(async (file) => {
      const urls = await sitemapUrls(file);
      const lastmod = urls.reduce((max, u) => (u.lastmod > max ? u.lastmod : max), "");
      return { file, lastmod, count: urls.length };
    }),
  );
  return new Response(renderIndex(files.filter((f) => f.count > 0)), { headers: XML_HEADERS });
}
