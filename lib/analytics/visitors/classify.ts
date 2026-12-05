// Pure helpers shared by the visitor tracker (client) and the collect
// endpoint (server). No DOM, no Node APIs — unit-tested in __tests__.
import { deriveSource } from "@/lib/analytics/attribution";

export type Channel = "direct" | "organic" | "ai" | "social" | "referral" | "campaign";

export const CHANNEL_LABEL: Record<Channel, string> = {
  direct: "Direct",
  organic: "Organic search",
  ai: "AI assistants",
  social: "Social",
  referral: "Referral",
  campaign: "Campaigns (UTM)",
};

// Social networks and messaging apps, matched on the referrer hostname.
// WhatsApp matters most for this audience, though WhatsApp links often arrive
// with no referrer at all and show up as "direct".
const SOCIAL_HOSTS: Record<string, string> = {
  "facebook.com": "facebook",
  "fb.com": "facebook",
  "fb.me": "facebook",
  "instagram.com": "instagram",
  "t.co": "twitter",
  "twitter.com": "twitter",
  "x.com": "twitter",
  "linkedin.com": "linkedin",
  "lnkd.in": "linkedin",
  "youtube.com": "youtube",
  "youtu.be": "youtube",
  "reddit.com": "reddit",
  "pinterest.com": "pinterest",
  "quora.com": "quora",
  "whatsapp.com": "whatsapp",
  "wa.me": "whatsapp",
  "t.me": "telegram",
  "telegram.org": "telegram",
  "threads.net": "threads",
};

const GOOGLE_APP_HOSTS = new Set(["com.google.android.googlequicksearchbox", "com.google.android.apps.searchlite"]);
export const GOOGLE_APP_SOURCE = "google app / discover";

function socialName(host: string): string | undefined {
  for (const [needle, name] of Object.entries(SOCIAL_HOSTS)) {
    if (host === needle || host.endsWith(`.${needle}`)) return name;
  }
  return undefined;
}

/**
 * Classifies where a session came from. Builds on deriveSource() — the same
 * "source / medium" labels lead attribution uses — and adds a social bucket
 * (deriveSource reports social sites as plain referrals, and lead attribution
 * keeps that behaviour so CRM reports don't shift).
 */
export function classifySource(input: {
  utmSource?: string | null;
  utmMedium?: string | null;
  referrerHost?: string | null;
  ownHost?: string | null;
}): { channel: Channel; source: string } {
  const referrerHost = input.referrerHost?.toLowerCase().replace(/^www\./, "") || undefined;
  const source = deriveSource({
    utmSource: input.utmSource ?? undefined,
    utmMedium: input.utmMedium ?? undefined,
    referrerHost,
    ownHost: input.ownHost ?? undefined,
  });
  if (input.utmSource) return { channel: "campaign", source };
  if (source === "(direct) / (none)") return { channel: "direct", source };
  // Android Google app (referrer android-app://com.google.android.googlequicksearchbox)
  // — where Google Discover's feed lives, so most of these visits are Discover
  // clicks (some are in-app searches). Discover in Chrome/iOS arrives as plain
  // google.com and can't be told apart; Search Console's Discover report is the
  // full count. Visitor analytics only: lead attribution (deriveSource) still
  // says "google / organic" so CRM reports don't shift.
  if (referrerHost && GOOGLE_APP_HOSTS.has(referrerHost)) return { channel: "organic", source: GOOGLE_APP_SOURCE };
  if (source.endsWith(" / ai-referral")) return { channel: "ai", source };
  if (source.endsWith(" / organic")) return { channel: "organic", source };
  const social = referrerHost ? socialName(referrerHost) : undefined;
  if (social) return { channel: "social", source: `${social} / social` };
  return { channel: "referral", source };
}

export type DeviceInfo = { deviceType: "mobile" | "tablet" | "desktop"; browser: string; os: string };

/** Coarse device/browser/OS families from a user-agent string. Families only, never versions. */
export function parseUserAgent(ua: string, opts: { touch?: boolean } = {}): DeviceInfo {
  let os = "Other";
  if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/CrOS/i.test(ua)) os = "ChromeOS";
  else if (/Windows NT/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  let deviceType: DeviceInfo["deviceType"] = "desktop";
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) deviceType = "tablet";
  else if (/Mobi|iPhone|iPod|Android/i.test(ua)) deviceType = "mobile";
  // iPadOS 13+ reports a desktop Mac user agent; the tracker sends a touch hint.
  if (os === "macOS" && opts.touch) {
    os = "iOS";
    deviceType = "tablet";
  }

  let browser = "Other";
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) browser = "Facebook app";
  else if (/Instagram/i.test(ua)) browser = "Instagram app";
  else if (/Edg(e|A|iOS)?\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/SamsungBrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/UCBrowser/i.test(ua)) browser = "UC Browser";
  else if (/FxiOS|Firefox\//i.test(ua)) browser = "Firefox";
  else if (/CriOS|Chrome\//i.test(ua)) browser = "Chrome";
  else if (/Safari\//i.test(ua)) browser = "Safari";

  return { deviceType, browser, os };
}

const BOT_UA =
  /bot\b|bot\/|crawl|spider|slurp|scrape|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|prerender|preview|facebookexternalhit|^whatsapp\/|embedly|python|curl|wget|httpclient|okhttp|java\/|go-http|axios|node-fetch|undici|phantom|selenium|puppeteer|playwright|chrome-lighthouse/i;

/** True for crawlers, link-preview fetchers, monitors and scripted clients. */
export function isBotUserAgent(ua: string | null | undefined): boolean {
  if (!ua || ua.length < 20) return true;
  return BOT_UA.test(ua);
}

// Areas that are never recorded, even if a beacon claims them: staff and
// signed-in dashboards, live classes, payments, and API/framework internals.
const UNTRACKED_PREFIXES = [
  "/admin",
  "/api",
  "/student",
  "/mentor",
  "/parent",
  "/session",
  "/payments",
  "/_next",
];

/**
 * Path only — no query string, no fragment, no trailing slash — capped in
 * length. Returns null for paths that must never be recorded.
 */
export function normalisePath(raw: string): string | null {
  let path = raw.split(/[?#]/)[0] ?? "";
  if (!path.startsWith("/")) return null;
  path = path.replace(/\/{2,}/g, "/");
  if (path.length > 1) path = path.replace(/\/+$/, "");
  if (UNTRACKED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return null;
  return path.slice(0, 300);
}

/** Bounce = a single-page visit that lasted under 10 seconds (GA4's "not engaged"). */
export const BOUNCE_MAX_SECONDS = 10;

/** Web Vitals thresholds from web.dev: [good ≤, poor >]. CLS is unitless. */
export const VITAL_THRESHOLDS = {
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
} as const;

export type VitalName = keyof typeof VITAL_THRESHOLDS;

export function rateVital(name: VitalName, value: number): "good" | "needs-improvement" | "poor" {
  const [good, poor] = VITAL_THRESHOLDS[name];
  if (value <= good) return "good";
  if (value > poor) return "poor";
  return "needs-improvement";
}
