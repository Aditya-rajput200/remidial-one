// Browser side of first-party visitor analytics. Used only by
// components/analytics/VisitorTracker.tsx on marketing pages.
//
// Visitor id: SHA-256 of the browser's configuration (user agent, platform,
// screen, colour depth, timezone, languages, CPU cores, memory, touch points)
// plus a random first-party seed, computed once and then kept in
// localStorage with a cookie as backup. Reusing the stored id means a visitor
// stays the same person when one signal changes (browser update, new
// monitor); the random seed means two identical phones never collide.
//
// Deliberately NOT done, because most visitors are Indian families and
// minors (DPDP data minimisation): no canvas/WebGL/audio fingerprinting, no
// raw configuration values leave the browser (only the hash does), and no
// attempt is made to re-identify someone who clears site data — they simply
// become a new visitor. Do-Not-Track, Global Privacy Control and the opt-out
// on /privacy-policy switch tracking off entirely.

const VISITOR_KEY = "r1_vid";
const SESSION_KEY = "r1_vs";
export const OPT_OUT_KEY = "r1_analytics_optout";
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 395; // matches server-side retention
export const COLLECT_URL = "/api/analytics/collect";

type NavigatorExtras = Navigator & {
  globalPrivacyControl?: boolean;
  deviceMemory?: number;
  userAgentData?: { platform?: string };
};

function safeGet(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(storage: Storage | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Storage blocked (private mode, quota) — the cookie / in-memory id still works.
  }
}

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name: string, value: string, maxAge: number): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`;
}

/** True when the visitor has asked not to be tracked, or the browser is automated. */
export function trackingBlocked(): boolean {
  if (typeof window === "undefined") return true;
  const nav = navigator as NavigatorExtras;
  if (nav.webdriver) return true;
  if (nav.globalPrivacyControl === true) return true;
  const dnt = nav.doNotTrack ?? (window as Window & { doNotTrack?: string }).doNotTrack;
  if (dnt === "1" || dnt === "yes") return true;
  return safeGet(window.localStorage, OPT_OUT_KEY) === "1";
}

/** Turns analytics off for this browser and forgets the visitor id. */
export function setAnalyticsOptOut(optOut: boolean): void {
  if (optOut) {
    safeSet(window.localStorage, OPT_OUT_KEY, "1");
    try {
      window.localStorage.removeItem(VISITOR_KEY);
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    writeCookie(VISITOR_KEY, "", 0);
  } else {
    try {
      window.localStorage.removeItem(OPT_OUT_KEY);
    } catch {
      // ignore
    }
  }
}

function randomId(bytes = 12): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, bytes * 2);
}

function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The configuration signals that go into the hash. Never sent anywhere as-is. */
function configurationSignals(): string[] {
  const nav = navigator as NavigatorExtras;
  let timeZone = "";
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    timeZone = "";
  }
  return [
    nav.userAgent,
    nav.userAgentData?.platform ?? nav.platform ?? "",
    `${screen.width}x${screen.height}`,
    String(screen.colorDepth),
    String(window.devicePixelRatio || 1),
    timeZone,
    (nav.languages ?? [nav.language]).join(","),
    String(nav.hardwareConcurrency ?? ""),
    String(nav.deviceMemory ?? ""),
    String(nav.maxTouchPoints ?? 0),
  ];
}

const HASH_RE = /^[a-f0-9]{64}$/;
let memoVisitor: string | null = null;

/** Stable per-browser visitor hash (see the header comment). */
export async function getVisitorHash(): Promise<string> {
  if (memoVisitor) return memoVisitor;
  const stored = safeGet(window.localStorage, VISITOR_KEY) ?? readCookie(VISITOR_KEY);
  let id = stored && HASH_RE.test(stored) ? stored : null;
  if (!id) {
    const material = [...configurationSignals(), randomId(16)].join("|");
    try {
      id = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(material)));
    } catch {
      // crypto.subtle needs a secure context; fall back to 32 random bytes.
      const buf = new Uint8Array(32);
      crypto.getRandomValues(buf);
      id = hex(buf.buffer);
    }
  }
  // Re-write both copies each visit so one restores the other.
  safeSet(window.localStorage, VISITOR_KEY, id);
  writeCookie(VISITOR_KEY, id, VISITOR_COOKIE_MAX_AGE);
  memoVisitor = id;
  return id;
}

type StoredSession = { id: string; last: number; campaign?: string };

/**
 * Current visit id. A new visit starts after 30 minutes of inactivity, or when
 * the visitor arrives through a different UTM campaign. `isNew` tells the
 * tracker to send referrer/UTM with this pageview.
 */
export function touchSession(campaign: string | undefined, now = Date.now()): { id: string; isNew: boolean } {
  let current: StoredSession | null = null;
  try {
    const raw = safeGet(window.localStorage, SESSION_KEY);
    current = raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    current = null;
  }
  const expired = !current || typeof current.id !== "string" || now - current.last > SESSION_TIMEOUT_MS;
  const newCampaign = Boolean(campaign && current && current.campaign !== campaign);
  const isNew = expired || newCampaign;
  const next: StoredSession = isNew
    ? { id: randomId(12), last: now, campaign }
    : { ...(current as StoredSession), last: now };
  safeSet(window.localStorage, SESSION_KEY, JSON.stringify(next));
  return { id: next.id, isNew };
}

export function newPageviewId(): string {
  return randomId(12);
}

/** Fire-and-forget delivery that survives page unload. */
export function sendEvents(events: unknown[]): void {
  if (!events.length) return;
  const body = JSON.stringify({ e: events });
  try {
    // text/plain keeps it a "simple" request; the endpoint parses the text itself.
    if (navigator.sendBeacon?.(COLLECT_URL, new Blob([body], { type: "text/plain" }))) return;
  } catch {
    // fall through to fetch
  }
  void fetch(COLLECT_URL, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(
    () => undefined,
  );
}
