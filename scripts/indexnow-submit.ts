// Submits URLs to IndexNow (Bing, Yandex and other participating engines).
//
//   npm run indexnow                    every URL in the live sitemaps
//   npm run indexnow -- <url> <url>     only these URLs
//   npm run indexnow -- --dry-run       list what would be sent, send nothing
//
// Run it after a deploy that adds or changes pages. Blog posts published from
// the admin AI pipeline are already pinged automatically (lib/blog-ai).
import { SITE_URL } from "@/lib/seo";
import { DEFAULT_INDEXNOW_KEY as KEY } from "@/lib/seo/indexnow-key";

const ENDPOINT = "https://api.indexnow.org/indexnow";
const KEY_LOCATION = `${SITE_URL}/${KEY}.txt`;
const BATCH = 10_000; // protocol limit per request

async function get(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${url} returned HTTP ${res.status}`);
  return res.text();
}

const locs = (xml: string) =>
  [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1].replaceAll("&amp;", "&"));

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const host = new URL(SITE_URL).host;

  let urls = args.filter((a) => !a.startsWith("--"));
  if (urls.length === 0) {
    const sitemaps = locs(await get(`${SITE_URL}/sitemap.xml`));
    urls = (await Promise.all(sitemaps.map(async (s) => locs(await get(s))))).flat();
  }

  urls = [...new Set(urls)];
  const foreign = urls.filter((u) => !u.startsWith(`${SITE_URL}/`) && u !== SITE_URL);
  if (foreign.length) throw new Error(`URLs not on ${host}: ${foreign.join(", ")}`);
  if (urls.length === 0) throw new Error("No URLs to submit");

  if (dryRun) {
    console.log(urls.join("\n"));
    console.log(`\n${urls.length} URL(s) would be submitted. Nothing was sent.`);
    return;
  }

  // IndexNow answers 403 if the key file is missing, so check before sending.
  if ((await get(KEY_LOCATION)).trim() !== KEY) {
    throw new Error(`${KEY_LOCATION} does not contain the key. Deploy first.`);
  }

  for (let i = 0; i < urls.length; i += BATCH) {
    const urlList = urls.slice(i, i + BATCH);
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key: KEY, keyLocation: KEY_LOCATION, urlList }),
      signal: AbortSignal.timeout(30_000),
    });
    // 200 = accepted, 202 = accepted with key validation still pending.
    if (!res.ok) throw new Error(`IndexNow returned HTTP ${res.status} ${await res.text()}`);
    console.log(`Submitted ${urlList.length} URL(s): HTTP ${res.status}`);
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
