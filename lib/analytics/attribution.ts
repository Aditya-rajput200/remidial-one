// Lead attribution — where a visitor first came from, and which page they
// converted on. Captured client-side (components/analytics/AttributionTracker)
// and sent with every lead form so the CRM can report leads by landing page,
// page family and source (the CRM's Lead model already has utmSource/
// utmMedium/utmCampaign/landingPage columns — the website just never sent them).
//
// Storage is best-effort: localStorage can be blocked (private mode, cleared
// site data), so every read/write is wrapped and the form still submits with
// whatever is available (at minimum the current page).

export type Attribution = {
  /** First page of the visitor's first recorded visit (path + query). */
  firstLandingPage?: string;
  /** External referrer on that first visit (hostname only). */
  firstReferrer?: string;
  /** Derived channel of the first touch, e.g. "google / organic". */
  firstSource?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  /** When the first touch was recorded (ISO). */
  firstSeenAt?: string;
  /** Page the form was submitted from (path only). */
  conversionPage?: string;
};

const STORAGE_KEY = "r1_attribution_v1";
// First-touch is kept for 90 days, the same window most ad/analytics tools use.
const FIRST_TOUCH_TTL_MS = 90 * 24 * 60 * 60 * 1000;

const SEARCH_ENGINES: Record<string, string> = {
  "google.": "google",
  "bing.com": "bing",
  "duckduckgo.com": "duckduckgo",
  "yahoo.": "yahoo",
  "ecosia.org": "ecosia",
  "yandex.": "yandex",
};

const AI_ASSISTANTS: Record<string, string> = {
  "chatgpt.com": "chatgpt",
  "chat.openai.com": "chatgpt",
  "perplexity.ai": "perplexity",
  "claude.ai": "claude",
  "gemini.google.com": "gemini",
  "copilot.microsoft.com": "copilot",
};

/** Derives a "source / medium" channel label from UTM params or referrer. Pure — unit-tested. */
export function deriveSource(input: { utmSource?: string; utmMedium?: string; referrerHost?: string; ownHost?: string }): string {
  if (input.utmSource) return `${input.utmSource} / ${input.utmMedium ?? "(none)"}`;
  const host = input.referrerHost?.toLowerCase();
  if (!host || (input.ownHost && host.endsWith(input.ownHost.replace(/^www\./, "")))) return "(direct) / (none)";
  for (const [needle, name] of Object.entries(AI_ASSISTANTS)) {
    if (host.includes(needle)) return `${name} / ai-referral`;
  }
  for (const [needle, name] of Object.entries(SEARCH_ENGINES)) {
    if (host.includes(needle)) return `${name} / organic`;
  }
  return `${host} / referral`;
}

function readStored(): Attribution | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Attribution;
    if (parsed.firstSeenAt && Date.now() - Date.parse(parsed.firstSeenAt) > FIRST_TOUCH_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Records first-touch attribution once per 90 days. A later visit that arrives
 * with fresh UTM params (a new campaign click) overwrites the UTM fields, since
 * that is the campaign that actually brought the visitor back.
 */
export function captureAttribution(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const p = url.searchParams;
  const utm = {
    utmSource: p.get("utm_source") ?? undefined,
    utmMedium: p.get("utm_medium") ?? undefined,
    utmCampaign: p.get("utm_campaign") ?? undefined,
    utmTerm: p.get("utm_term") ?? undefined,
    utmContent: p.get("utm_content") ?? undefined,
  };
  const existing = readStored();
  let referrerHost: string | undefined;
  try {
    referrerHost = document.referrer ? new URL(document.referrer).hostname : undefined;
  } catch {
    referrerHost = undefined;
  }

  if (existing && !utm.utmSource) return;

  const next: Attribution = existing
    ? { ...existing, ...utm, firstSource: deriveSource({ ...utm, referrerHost, ownHost: url.hostname }) }
    : {
        firstLandingPage: `${url.pathname}${url.search}`.slice(0, 500),
        firstReferrer: referrerHost,
        firstSource: deriveSource({ ...utm, referrerHost, ownHost: url.hostname }),
        firstSeenAt: new Date().toISOString(),
        ...utm,
      };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage blocked — getAttribution() falls back to the current page only.
  }
}

/** Attribution payload to attach to a form submission. Always includes the conversion page. */
export function getAttribution(): Attribution {
  if (typeof window === "undefined") return {};
  const stored = readStored() ?? {};
  return { ...stored, conversionPage: window.location.pathname.slice(0, 300) };
}
