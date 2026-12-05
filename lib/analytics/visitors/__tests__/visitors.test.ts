import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  classifySource,
  isBotUserAgent,
  normalisePath,
  parseUserAgent,
  rateVital,
} from "@/lib/analytics/visitors/classify";
import { collectPayload } from "@/lib/analytics/visitors/events";
import { dateKeys, istDateKey, istStartOfDay, parseRange } from "@/lib/analytics/visitors/dates";

const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const SAFARI_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const EDGE_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
const ANDROID_TABLET =
  "Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HASH = "a".repeat(64);

describe("classifySource", () => {
  it("puts UTM-tagged traffic in campaigns", () => {
    expect(classifySource({ utmSource: "facebook", utmMedium: "cpc", referrerHost: "facebook.com" })).toEqual({
      channel: "campaign",
      source: "facebook / cpc",
    });
  });
  it("classifies search, AI assistants, social, referral and direct", () => {
    expect(classifySource({ referrerHost: "www.google.co.in" }).channel).toBe("organic");
    expect(classifySource({ referrerHost: "chatgpt.com" })).toEqual({ channel: "ai", source: "chatgpt / ai-referral" });
    expect(classifySource({ referrerHost: "l.facebook.com" })).toEqual({ channel: "social", source: "facebook / social" });
    expect(classifySource({ referrerHost: "wa.me" }).channel).toBe("social");
    expect(classifySource({ referrerHost: "parentsforum.in" })).toEqual({
      channel: "referral",
      source: "parentsforum.in / referral",
    });
    expect(classifySource({})).toEqual({ channel: "direct", source: "(direct) / (none)" });
  });
  it("labels Android Google app referrals (Discover's home) separately, still organic", () => {
    expect(classifySource({ referrerHost: "com.google.android.googlequicksearchbox" })).toEqual({
      channel: "organic",
      source: "google app / discover",
    });
    expect(classifySource({ referrerHost: "www.google.com" })).toEqual({ channel: "organic", source: "google / organic" });
  });
  it("treats self-referrals as direct", () => {
    expect(classifySource({ referrerHost: "remedial-one.in", ownHost: "www.remedial-one.in" }).channel).toBe("direct");
  });
});

describe("parseUserAgent", () => {
  it("returns coarse device, browser and OS families", () => {
    expect(parseUserAgent(CHROME_ANDROID)).toEqual({ deviceType: "mobile", browser: "Chrome", os: "Android" });
    expect(parseUserAgent(SAFARI_IPHONE)).toEqual({ deviceType: "mobile", browser: "Safari", os: "iOS" });
    expect(parseUserAgent(EDGE_WINDOWS)).toEqual({ deviceType: "desktop", browser: "Edge", os: "Windows" });
    expect(parseUserAgent(ANDROID_TABLET)).toEqual({ deviceType: "tablet", browser: "Chrome", os: "Android" });
    expect(parseUserAgent(SAFARI_MAC)).toEqual({ deviceType: "desktop", browser: "Safari", os: "macOS" });
  });
  it("uses the touch hint to tell iPadOS from macOS", () => {
    expect(parseUserAgent(SAFARI_MAC, { touch: true })).toEqual({ deviceType: "tablet", browser: "Safari", os: "iOS" });
  });
});

describe("isBotUserAgent", () => {
  it("flags crawlers, previews, headless browsers and scripts", () => {
    expect(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(isBotUserAgent("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)")).toBe(true);
    expect(isBotUserAgent("WhatsApp/2.23.20.0 A")).toBe(true);
    expect(isBotUserAgent(CHROME_ANDROID.replace("Chrome/", "HeadlessChrome/"))).toBe(true);
    expect(isBotUserAgent("python-requests/2.31.0 something long")).toBe(true);
    expect(isBotUserAgent("")).toBe(true);
    expect(isBotUserAgent(null)).toBe(true);
  });
  it("lets real browsers through", () => {
    expect(isBotUserAgent(CHROME_ANDROID)).toBe(false);
    expect(isBotUserAgent(SAFARI_IPHONE)).toBe(false);
    expect(isBotUserAgent(EDGE_WINDOWS)).toBe(false);
  });
});

describe("normalisePath", () => {
  it("keeps the path only", () => {
    expect(normalisePath("/online-tuition/maths/?utm_source=x#top")).toBe("/online-tuition/maths");
    expect(normalisePath("/reset-password?token=secret")).toBe("/reset-password");
    expect(normalisePath("/")).toBe("/");
    expect(normalisePath("//learn//algebra")).toBe("/learn/algebra");
  });
  it("refuses dashboards, admin, API and non-paths", () => {
    expect(normalisePath("/admin")).toBeNull();
    expect(normalisePath("/admin/analytics")).toBeNull();
    expect(normalisePath("/api/analytics/collect")).toBeNull();
    expect(normalisePath("/student/dashboard")).toBeNull();
    expect(normalisePath("/parent/progress")).toBeNull();
    expect(normalisePath("https://evil.example/")).toBeNull();
    // A marketing page that merely starts with the same letters is fine.
    expect(normalisePath("/administration-tips")).toBe("/administration-tips");
  });
});

describe("rateVital", () => {
  it("applies web.dev thresholds", () => {
    expect(rateVital("LCP", 2400)).toBe("good");
    expect(rateVital("LCP", 3000)).toBe("needs-improvement");
    expect(rateVital("LCP", 4100)).toBe("poor");
    expect(rateVital("CLS", 0.05)).toBe("good");
    expect(rateVital("INP", 600)).toBe("poor");
  });
});

describe("collectPayload", () => {
  it("accepts a pageview + end batch", () => {
    const parsed = collectPayload.safeParse({
      e: [
        { t: "end", s: "sess_12345678", p: "pv_aaaaaaaaaa", dur: 12000, scroll: 80 },
        { t: "pv", v: HASH, s: "sess_12345678", p: "pv_bbbbbbbbbb", path: "/learn", utm: { source: "google" } },
      ],
    });
    expect(parsed.success).toBe(true);
  });
  it("rejects raw identifiers, oversized batches and unknown vitals", () => {
    expect(collectPayload.safeParse({ e: [{ t: "pv", v: "not-a-hash", s: "sess_12345678", p: "pv_aaaaaaaa", path: "/" }] }).success).toBe(false);
    expect(collectPayload.safeParse({ e: [] }).success).toBe(false);
    expect(
      collectPayload.safeParse({ e: Array.from({ length: 11 }, () => ({ t: "end", s: "sess_12345678", p: "pv_aaaaaaaa", dur: 1, scroll: 1 })) })
        .success,
    ).toBe(false);
    expect(collectPayload.safeParse({ e: [{ t: "vit", s: "sess_12345678", p: "pv_aaaaaaaa", name: "FID", value: 10 }] }).success).toBe(false);
  });
});

describe("IST date helpers", () => {
  it("buckets by Indian calendar day", () => {
    // 20:00 UTC on 30 Nov is 01:30 IST on 1 Dec.
    const now = new Date("2026-11-30T20:00:00Z");
    expect(istDateKey(now)).toBe("2026-12-01");
    expect(istStartOfDay(now, 0).toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(dateKeys(now, 3)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });
  it("only allows the offered ranges", () => {
    expect(parseRange("7")).toBe(7);
    expect(parseRange("90")).toBe(90);
    expect(parseRange("365")).toBe(30);
    expect(parseRange(null)).toBe(30);
  });
});

// --- Ingest, against an in-memory stand-in for the three tables -----------

type Row = Record<string, unknown> & { id: string };
const db = { visitor: [] as Row[], visitorSession: [] as Row[], pageView: [] as Row[] };
let seq = 0;

function table(name: keyof typeof db, uniqueKey: string) {
  const rows = () => db[name];
  const match = (where: Record<string, unknown>) => rows().find((r) => Object.entries(where).every(([k, v]) => r[k] === v));
  return {
    findUnique: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const row = match(where);
      if (!row) return null;
      if (name === "pageView") return { ...row, session: db.visitorSession.find((s) => s.id === row.sessionId) };
      return row;
    }),
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      if (rows().some((r) => r[uniqueKey] === data[uniqueKey])) throw Object.assign(new Error("dup"), { code: "P2002" });
      const row = { durationSec: 0, pageviews: 0, sessionCount: 0, ...data, id: `${name}_${++seq}` } as Row;
      rows().push(row);
      return row;
    }),
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      const row = rows().find((r) => r.id === where.id)!;
      for (const [k, v] of Object.entries(data)) {
        if (v && typeof v === "object" && "increment" in v) row[k] = Number(row[k] ?? 0) + Number((v as { increment: number }).increment);
        else row[k] = v;
      }
      return row;
    }),
    deleteMany: vi.fn(async () => ({ count: 0 })),
  };
}

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    visitor: table("visitor", "visitorHash"),
    visitorSession: table("visitorSession", "clientId"),
    pageView: table("pageView", "clientId"),
  },
}));

describe("recordEvents", () => {
  beforeEach(() => {
    db.visitor.length = 0;
    db.visitorSession.length = 0;
    db.pageView.length = 0;
  });

  const ctx = (at: string) => ({
    userAgent: CHROME_ANDROID,
    ownHost: "www.remedial-one.in",
    geo: { country: "IN", region: "MH", city: "Pune" },
    now: new Date(at),
  });

  it("creates a visitor, session and pageview, then extends the visit", async () => {
    const { recordEvents } = await import("@/lib/analytics/visitors/collect");
    await recordEvents(
      [{ t: "pv", v: HASH, s: "sess_12345678", p: "pv_aaaaaaaa", path: "/online-tuition?x=1", ref: "www.google.com" }],
      ctx("2026-12-01T05:00:00Z"),
    );
    expect(db.visitor).toHaveLength(1);
    expect(db.visitor[0]).toMatchObject({ firstChannel: "organic", firstLandingPath: "/online-tuition", country: "IN", sessionCount: 1 });
    expect(db.visitorSession[0]).toMatchObject({ isNewVisitor: true, channel: "organic", entryPath: "/online-tuition", pageviews: 1 });
    expect(db.pageView[0]).toMatchObject({ path: "/online-tuition", isEntry: true });

    await recordEvents(
      [
        { t: "end", s: "sess_12345678", p: "pv_aaaaaaaa", dur: 40_000, scroll: 70 },
        { t: "pv", v: HASH, s: "sess_12345678", p: "pv_bbbbbbbb", path: "/learn" },
        { t: "vit", s: "sess_12345678", p: "pv_aaaaaaaa", name: "LCP", value: 2100.4 },
      ],
      ctx("2026-12-01T05:01:00Z"),
    );
    expect(db.visitor).toHaveLength(1);
    expect(db.visitorSession).toHaveLength(1);
    expect(db.visitorSession[0]).toMatchObject({ pageviews: 2, exitPath: "/learn", durationSec: 60 });
    expect(db.pageView[0]).toMatchObject({ durationMs: 40_000, scrollDepth: 70, lcpMs: 2100 });

    // A later, shorter "end" for the same page never shrinks what was recorded.
    await recordEvents([{ t: "end", s: "sess_12345678", p: "pv_aaaaaaaa", dur: 5_000, scroll: 10 }], ctx("2026-12-01T05:02:00Z"));
    expect(db.pageView[0]).toMatchObject({ durationMs: 40_000, scrollDepth: 70 });
  });

  it("ignores a session replayed under a different visitor, and events for another session's pageview", async () => {
    const { recordEvents } = await import("@/lib/analytics/visitors/collect");
    await recordEvents([{ t: "pv", v: HASH, s: "sess_12345678", p: "pv_aaaaaaaa", path: "/" }], ctx("2026-12-01T05:00:00Z"));
    await recordEvents([{ t: "pv", v: "b".repeat(64), s: "sess_12345678", p: "pv_cccccccc", path: "/faq" }], ctx("2026-12-01T05:00:30Z"));
    expect(db.pageView).toHaveLength(1);
    await recordEvents([{ t: "end", s: "sess_other999", p: "pv_aaaaaaaa", dur: 99_000, scroll: 100 }], ctx("2026-12-01T05:01:00Z"));
    expect(db.pageView[0].durationMs).toBeUndefined();
  });

  it("records vitals batched with their pageview, and waits once for a pageview still being written", async () => {
    const { recordEvents } = await import("@/lib/analytics/visitors/collect");
    await recordEvents(
      [
        { t: "pv", v: HASH, s: "sess_12345678", p: "pv_aaaaaaaa", path: "/" },
        { t: "vit", s: "sess_12345678", p: "pv_aaaaaaaa", name: "TTFB", value: 310.6 },
        { t: "vit", s: "sess_12345678", p: "pv_aaaaaaaa", name: "CLS", value: 0.04321 },
      ],
      ctx("2026-12-01T05:00:00Z"),
    );
    expect(db.pageView[0]).toMatchObject({ ttfbMs: 311, cls: 0.043 });

    vi.useFakeTimers();
    try {
      const late = recordEvents([{ t: "vit", s: "sess_87654321", p: "pv_bbbbbbbb", name: "LCP", value: 1800 }], ctx("2026-12-01T05:00:01Z"));
      await recordEvents([{ t: "pv", v: HASH, s: "sess_87654321", p: "pv_bbbbbbbb", path: "/faq" }], ctx("2026-12-01T05:00:01Z"));
      await vi.runAllTimersAsync();
      await late;
    } finally {
      vi.useRealTimers();
    }
    expect(db.pageView.find((row) => row.path === "/faq")).toMatchObject({ lcpMs: 1800 });
  });

  it("drops untracked paths entirely", async () => {
    const { recordEvents } = await import("@/lib/analytics/visitors/collect");
    await recordEvents([{ t: "pv", v: HASH, s: "sess_12345678", p: "pv_aaaaaaaa", path: "/admin/leads" }], ctx("2026-12-01T05:00:00Z"));
    expect(db.visitor).toHaveLength(0);
  });
});
