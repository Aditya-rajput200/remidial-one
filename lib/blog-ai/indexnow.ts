import "server-only";
import { SITE_URL } from "@/lib/seo";

/**
 * IndexNow ping (https://www.indexnow.org) — tells Bing, Yandex and other
 * participating engines to crawl a URL now instead of waiting for a natural
 * recrawl. Best-effort only: a failed ping must never block or roll back a
 * successful publish, so every path here resolves, never throws.
 *
 * Setup: generate a key (32+ hex chars) and set INDEXNOW_KEY. The key
 * verification file is served by app/indexnow-key.txt/route.ts; we point
 * IndexNow at it via `keyLocation` rather than the conventional
 * `/<key>.txt` root path so no dynamic catch-all route is needed.
 */

const ENDPOINT = "https://api.indexnow.org/indexnow";
const KEY_FILE_PATH = "/indexnow-key.txt";

export function indexNowKey(): string | undefined {
  return process.env.INDEXNOW_KEY?.trim() || undefined;
}

export function indexNowKeyLocation(): string {
  return `${SITE_URL}${KEY_FILE_PATH}`;
}

export type IndexNowOutcome =
  | { ok: true; submitted: number }
  | { ok: false; reason: "not_configured" | "request_failed"; detail?: string };

/**
 * Submits one or more absolute URLs to IndexNow. Swallows all errors (logs
 * them) and returns an outcome the caller can record but should not act on.
 */
export async function pingIndexNow(urls: string[]): Promise<IndexNowOutcome> {
  const key = indexNowKey();
  if (!key) {
    console.warn("[indexnow] INDEXNOW_KEY not set — skipping ping for", urls);
    return { ok: false, reason: "not_configured" };
  }

  const cleaned = urls.filter((u) => u.startsWith("http"));
  if (cleaned.length === 0) return { ok: true, submitted: 0 };

  let host: string;
  try {
    host = new URL(SITE_URL).host;
  } catch {
    return { ok: false, reason: "request_failed", detail: "SITE_URL is not a valid URL" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key, keyLocation: indexNowKeyLocation(), urlList: cleaned }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    // IndexNow returns 200 or 202 on success; 4xx means key/host problems.
    if (response.ok || response.status === 202) {
      return { ok: true, submitted: cleaned.length };
    }
    const detail = await response.text().catch(() => "");
    console.warn(`[indexnow] ping returned ${response.status}`, detail);
    return { ok: false, reason: "request_failed", detail: `HTTP ${response.status}` };
  } catch (error) {
    console.warn("[indexnow] ping threw", error);
    return { ok: false, reason: "request_failed", detail: (error as Error).message };
  }
}
