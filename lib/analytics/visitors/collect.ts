import "server-only";
import { prisma } from "@/lib/db/prisma";
import { classifySource, normalisePath, parseUserAgent } from "@/lib/analytics/visitors/classify";
import type { CollectEvent, PageEndEvent, PageviewEvent, VitalEvent } from "@/lib/analytics/visitors/events";

export type CollectContext = {
  userAgent: string;
  /** Request host, so self-referrals count as direct. */
  ownHost: string | null;
  geo: { country: string | null; region: string | null; city: string | null };
  now: Date;
};

/** A visit can't plausibly run longer than this; anything above is a stale tab. */
const MAX_SESSION_SECONDS = 4 * 60 * 60;

/** Raw analytics older than ~13 months is deleted (data minimisation). */
const RETENTION_DAYS = 395;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

function clean(value: string | null | undefined, max = 100): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/**
 * Reads coarse location from CDN headers (Vercel, then Cloudflare). The IP
 * address itself is never read or stored.
 */
export function geoFromHeaders(headers: Headers): CollectContext["geo"] {
  const decode = (value: string | null) => {
    if (!value) return null;
    try {
      return clean(decodeURIComponent(value), 80);
    } catch {
      return null;
    }
  };
  const country = clean(headers.get("x-vercel-ip-country") ?? headers.get("cf-ipcountry"), 2)?.toUpperCase() ?? null;
  return {
    country: country && /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null,
    region: decode(headers.get("x-vercel-ip-country-region")),
    city: decode(headers.get("x-vercel-ip-city")),
  };
}

async function recordPageview(event: PageviewEvent, ctx: CollectContext): Promise<void> {
  const path = normalisePath(event.path);
  if (!path) return;

  const device = parseUserAgent(ctx.userAgent, { touch: event.touch });
  const utm = {
    utmSource: clean(event.utm?.source),
    utmMedium: clean(event.utm?.medium),
    utmCampaign: clean(event.utm?.campaign),
    utmTerm: clean(event.utm?.term),
    utmContent: clean(event.utm?.content),
  };
  const referrerHost = clean(event.ref, 255)?.toLowerCase() ?? null;
  const { channel, source } = classifySource({ ...utm, referrerHost, ownHost: ctx.ownHost });

  // 1. Visitor — created on first sight, otherwise just touched.
  let visitorCreated = false;
  let visitor = await prisma.visitor.findUnique({ where: { visitorHash: event.v }, select: { id: true } });
  if (!visitor) {
    try {
      visitor = await prisma.visitor.create({
        data: {
          visitorHash: event.v,
          firstSeenAt: ctx.now,
          lastSeenAt: ctx.now,
          ...device,
          ...ctx.geo,
          firstChannel: channel,
          firstSource: source,
          firstLandingPath: path,
        },
        select: { id: true },
      });
      visitorCreated = true;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      visitor = await prisma.visitor.findUnique({ where: { visitorHash: event.v }, select: { id: true } });
      if (!visitor) return;
    }
  }

  // 2. Session — the first pageview of a visit creates it and fixes its source.
  let session = await prisma.visitorSession.findUnique({
    where: { clientId: event.s },
    select: { id: true, visitorId: true, startedAt: true, durationSec: true },
  });
  let sessionCreated = false;
  if (!session) {
    try {
      session = await prisma.visitorSession.create({
        data: {
          clientId: event.s,
          visitorId: visitor.id,
          isNewVisitor: visitorCreated,
          startedAt: ctx.now,
          lastActivityAt: ctx.now,
          entryPath: path,
          exitPath: path,
          channel,
          source,
          referrerHost,
          ...utm,
          ...device,
          ...ctx.geo,
        },
        select: { id: true, visitorId: true, startedAt: true, durationSec: true },
      });
      sessionCreated = true;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      session = await prisma.visitorSession.findUnique({
        where: { clientId: event.s },
        select: { id: true, visitorId: true, startedAt: true, durationSec: true },
      });
      if (!session) return;
    }
  }
  // A session id replayed under someone else's visitor hash is ignored.
  if (session.visitorId !== visitor.id) return;

  if (!visitorCreated || sessionCreated) {
    await prisma.visitor.update({
      where: { id: visitor.id },
      data: { lastSeenAt: ctx.now, ...(sessionCreated ? { sessionCount: { increment: 1 } } : {}) },
    });
  }

  // 3. Pageview — duplicates (a retried beacon) are dropped.
  try {
    await prisma.pageView.create({
      data: {
        clientId: event.p,
        sessionId: session.id,
        visitorId: visitor.id,
        path,
        isEntry: sessionCreated,
        createdAt: ctx.now,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return;
    throw error;
  }

  const elapsed = Math.round((ctx.now.getTime() - session.startedAt.getTime()) / 1000);
  await prisma.visitorSession.update({
    where: { id: session.id },
    data: {
      pageviews: { increment: 1 },
      exitPath: path,
      lastActivityAt: ctx.now,
      durationSec: Math.min(MAX_SESSION_SECONDS, Math.max(session.durationSec, elapsed)),
    },
  });
}

/** Finds a pageview by its client id, only if it belongs to the claimed session. */
async function findOwnedPageview(pageviewId: string, sessionClientId: string) {
  const view = await prisma.pageView.findUnique({
    where: { clientId: pageviewId },
    select: {
      id: true,
      durationMs: true,
      scrollDepth: true,
      session: { select: { id: true, clientId: true, startedAt: true, durationSec: true } },
    },
  });
  return view && view.session.clientId === sessionClientId ? view : null;
}

async function recordPageEnd(event: PageEndEvent, ctx: CollectContext): Promise<void> {
  const view = await findOwnedPageview(event.p, event.s);
  if (!view) return;
  // "end" can fire more than once for a page (tab hidden, then left): keep the maxima.
  await prisma.pageView.update({
    where: { id: view.id },
    data: {
      durationMs: Math.max(view.durationMs ?? 0, event.dur),
      scrollDepth: Math.max(view.scrollDepth ?? 0, event.scroll),
    },
  });
  const elapsed = Math.round((ctx.now.getTime() - view.session.startedAt.getTime()) / 1000);
  await prisma.visitorSession.update({
    where: { id: view.session.id },
    data: {
      lastActivityAt: ctx.now,
      durationSec: Math.min(MAX_SESSION_SECONDS, Math.max(view.session.durationSec, elapsed)),
    },
  });
}

const VITAL_COLUMN = { LCP: "lcpMs", INP: "inpMs", CLS: "cls", FCP: "fcpMs", TTFB: "ttfbMs" } as const;

/** How long a vital waits for its pageview's beacon (sent moments earlier) to be written. */
export const VITAL_RETRY_MS = 1500;

async function recordVital(event: VitalEvent): Promise<void> {
  let view = await findOwnedPageview(event.p, event.s);
  if (!view) {
    // Beacons are processed concurrently, so a vital sent right after its
    // pageview can arrive first. Give the pageview one chance to land.
    await new Promise((resolve) => setTimeout(resolve, VITAL_RETRY_MS));
    view = await findOwnedPageview(event.p, event.s);
  }
  if (!view) return;
  const column = VITAL_COLUMN[event.name];
  const value = event.name === "CLS" ? Math.round(event.value * 1000) / 1000 : Math.round(event.value);
  await prisma.pageView.update({ where: { id: view.id }, data: { [column]: value } });
}

export async function recordEvents(events: CollectEvent[], ctx: CollectContext): Promise<void> {
  // Sequential on purpose: a batch is usually "end of page A" + "pageview B"
  // for the same session, and B's session update should land after A's.
  for (const event of events) {
    if (event.t === "pv") await recordPageview(event, ctx);
    else if (event.t === "end") await recordPageEnd(event, ctx);
    else await recordVital(event);
  }
}

/**
 * Deletes analytics older than the retention window. Cheap (indexed range
 * deletes, cascading to pageviews), so it runs opportunistically from the
 * collect endpoint instead of needing another cron.
 */
export async function purgeExpiredAnalytics(now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.visitorSession.deleteMany({ where: { startedAt: { lt: cutoff } } });
  await prisma.visitor.deleteMany({ where: { lastSeenAt: { lt: cutoff } } });
}
