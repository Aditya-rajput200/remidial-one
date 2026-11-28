import { SITEMAP_FILES, sitemapUrls, renderUrlset, XML_HEADERS, type SitemapFile } from "@/lib/seo/sitemaps";

// One sitemap per page family: /sitemaps/pages.xml, /sitemaps/tuition.xml, …
// Only URLs that pass the quality gate (lib/seo/inventory) are listed, each
// with the date of its last real content change — never the build time.
export const revalidate = 3600;

export async function GET(_request: Request, ctx: RouteContext<"/sitemaps/[file]">) {
  const { file } = await ctx.params;
  const name = file.replace(/\.xml$/, "") as SitemapFile;
  if (!file.endsWith(".xml") || !SITEMAP_FILES.includes(name)) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(renderUrlset(await sitemapUrls(name)), { headers: XML_HEADERS });
}
