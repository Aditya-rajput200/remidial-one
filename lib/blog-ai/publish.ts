import "server-only";
import { revalidatePath } from "next/cache";
import { SITE_URL } from "@/lib/seo";
import { pingIndexNow } from "@/lib/blog-ai/indexnow";
import { releasePathForLivePage } from "@/lib/seo/urlRedirects";

/**
 * Post-publish side effects shared by the approve route (and any future
 * republish path): refresh the ISR caches for the blog routes + sitemap, then
 * fire the IndexNow ping. All best-effort — a failure here is logged and
 * swallowed so it can never roll back a publish that already committed.
 */
export async function propagatePublishedPost(slug: string): Promise<{ liveUrl: string; indexNow: string }> {
  const liveUrl = `${SITE_URL}/blog/${slug}`;
  // The post is live at this URL now — a redirect parked there would hide it.
  await releasePathForLivePage(`/blog/${slug}`);

  try {
    // The public pages use time-based ISR (revalidate = 60); nudge them so
    // the new/updated post shows immediately instead of up to a minute later.
    revalidatePath("/blog");
    revalidatePath("/blog/page/[page]", "page");
    revalidatePath(`/blog/${slug}`);
    revalidatePath("/blog/[slug]", "page");
    revalidatePath("/sitemap.xml");
  } catch (error) {
    console.warn("[blog-ai] revalidatePath failed", error);
  }

  let indexNow = "skipped";
  try {
    const outcome = await pingIndexNow([liveUrl]);
    indexNow = outcome.ok ? `submitted ${outcome.submitted}` : outcome.reason;
  } catch (error) {
    // pingIndexNow already swallows, but belt and braces — never bubble.
    console.warn("[blog-ai] IndexNow ping threw", error);
    indexNow = "request_failed";
  }

  // TODO(google-search-console): when Search Console API credentials are
  // configured in this project (a service-account JSON + verified property),
  // also submit `liveUrl` to the Google Indexing API here. Not implemented —
  // no GSC credentials exist in this environment. See
  // https://developers.google.com/search/apis/indexing-api/v3/using-api

  return { liveUrl, indexNow };
}
