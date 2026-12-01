import "server-only";
import { prisma } from "@/lib/db/prisma";
import { BOUNCE_MAX_SECONDS, VITAL_THRESHOLDS, type VitalName } from "@/lib/analytics/visitors/classify";
import { ANALYTICS_TZ, dateKeys, istStartOfDay, type RangeDays } from "@/lib/analytics/visitors/dates";

export { parseRange, type RangeDays } from "@/lib/analytics/visitors/dates";

// Reporting queries for /admin (overview charts) and /admin/analytics.
// Days are bucketed in IST because the business and most visitors are in
// India. Raw tables + the (startedAt) / (path, createdAt) indexes keep 90-day
// ranges fast at this site's traffic; add a daily rollup table if a range
// ever needs to scan millions of rows.

const n = (value: unknown): number => (value === null || value === undefined ? 0 : Number(value));
const nOrNull = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

export type DailyPoint = {
  date: string;
  visitors: number;
  newVisitors: number;
  returningVisitors: number;
  sessions: number;
  pageviews: number;
};

export type VisitorOverview = {
  days: RangeDays;
  series: DailyPoint[];
  totals: {
    visitors: number;
    newVisitors: number;
    sessions: number;
    pageviews: number;
    avgSessionSec: number;
    bounceRate: number;
    pagesPerSession: number;
  };
  today: { visitors: number; newVisitors: number; sessions: number };
};

export async function getVisitorOverview(days: RangeDays, now = new Date()): Promise<VisitorOverview> {
  const from = istStartOfDay(now, days - 1);
  const todayStart = istStartOfDay(now, 0);

  const [sessionRows, pageviewRows, totalsRows, todayRows] = await Promise.all([
    prisma.$queryRaw<{ d: string; sessions: bigint; visitors: bigint; new_visitors: bigint }[]>`
      SELECT to_char(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${ANALYTICS_TZ}, 'YYYY-MM-DD') AS d,
             count(*) AS sessions,
             count(DISTINCT "visitorId") AS visitors,
             count(DISTINCT "visitorId") FILTER (WHERE "isNewVisitor") AS new_visitors
      FROM "VisitorSession"
      WHERE "startedAt" >= ${from}
      GROUP BY 1`,
    prisma.$queryRaw<{ d: string; pageviews: bigint }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${ANALYTICS_TZ}, 'YYYY-MM-DD') AS d,
             count(*) AS pageviews
      FROM "PageView"
      WHERE "createdAt" >= ${from}
      GROUP BY 1`,
    prisma.$queryRaw<
      { sessions: bigint; visitors: bigint; new_visitors: bigint; pageviews: bigint; avg_sec: number | null; bounces: bigint }[]
    >`
      SELECT count(*) AS sessions,
             count(DISTINCT "visitorId") AS visitors,
             count(DISTINCT "visitorId") FILTER (WHERE "isNewVisitor") AS new_visitors,
             coalesce(sum("pageviews"), 0) AS pageviews,
             avg("durationSec")::float8 AS avg_sec,
             count(*) FILTER (WHERE "pageviews" <= 1 AND "durationSec" < ${BOUNCE_MAX_SECONDS}) AS bounces
      FROM "VisitorSession"
      WHERE "startedAt" >= ${from}`,
    prisma.$queryRaw<{ sessions: bigint; visitors: bigint; new_visitors: bigint }[]>`
      SELECT count(*) AS sessions,
             count(DISTINCT "visitorId") AS visitors,
             count(DISTINCT "visitorId") FILTER (WHERE "isNewVisitor") AS new_visitors
      FROM "VisitorSession"
      WHERE "startedAt" >= ${todayStart}`,
  ]);

  const byDay = new Map(sessionRows.map((row) => [row.d, row]));
  const pvByDay = new Map(pageviewRows.map((row) => [row.d, n(row.pageviews)]));
  const series = dateKeys(now, days).map((date) => {
    const row = byDay.get(date);
    const visitors = n(row?.visitors);
    const newVisitors = n(row?.new_visitors);
    return {
      date,
      visitors,
      newVisitors,
      returningVisitors: Math.max(0, visitors - newVisitors),
      sessions: n(row?.sessions),
      pageviews: pvByDay.get(date) ?? 0,
    };
  });

  const t = totalsRows[0];
  const sessions = n(t?.sessions);
  const today = todayRows[0];
  return {
    days,
    series,
    totals: {
      visitors: n(t?.visitors),
      newVisitors: n(t?.new_visitors),
      sessions,
      pageviews: n(t?.pageviews),
      avgSessionSec: Math.round(n(t?.avg_sec)),
      bounceRate: sessions ? n(t?.bounces) / sessions : 0,
      pagesPerSession: sessions ? n(t?.pageviews) / sessions : 0,
    },
    today: { visitors: n(today?.visitors), newVisitors: n(today?.new_visitors), sessions: n(today?.sessions) },
  };
}

export type BreakdownRow = { label: string; sessions: number; visitors: number };

export type VitalSummary = {
  name: VitalName;
  samples: number;
  p75: number | null;
  good: number;
  needsImprovement: number;
  poor: number;
};

export type AnalyticsReport = {
  days: RangeDays;
  landingPages: { path: string; sessions: number; bounceRate: number; avgSessionSec: number }[];
  topPages: { path: string; views: number; visitors: number; avgTimeSec: number | null; avgScroll: number | null }[];
  exitPages: { path: string; sessions: number }[];
  channels: { channel: string; sessions: number; visitors: number; newVisitors: number }[];
  sources: BreakdownRow[];
  referrers: BreakdownRow[];
  campaigns: { source: string; medium: string; campaign: string; sessions: number; visitors: number }[];
  devices: BreakdownRow[];
  browsers: BreakdownRow[];
  os: BreakdownRow[];
  countries: BreakdownRow[];
  cities: BreakdownRow[];
  engagement: { avgTimeOnPageSec: number | null; avgScroll: number | null };
  vitals: VitalSummary[];
  pageVitals: { path: string; samples: number; lcp: number | null; inp: number | null; cls: number | null }[];
};

type RawBreakdown = { label: string | null; sessions: bigint; visitors: bigint }[];
const toBreakdown = (rows: RawBreakdown): BreakdownRow[] =>
  rows.map((row) => ({ label: row.label ?? "Unknown", sessions: n(row.sessions), visitors: n(row.visitors) }));

const VITAL_COLUMNS: Record<VitalName, string> = {
  LCP: "lcpMs",
  INP: "inpMs",
  CLS: "cls",
  FCP: "fcpMs",
  TTFB: "ttfbMs",
};

async function vitalSummary(name: VitalName, from: Date): Promise<VitalSummary> {
  const [good, poor] = VITAL_THRESHOLDS[name];
  // Column names come from the fixed map above, never from input.
  const column = `"${VITAL_COLUMNS[name]}"`;
  const rows = await prisma.$queryRawUnsafe<
    { samples: bigint; p75: number | null; good: bigint; poor: bigint }[]
  >(
    `SELECT count(${column}) AS samples,
            percentile_cont(0.75) WITHIN GROUP (ORDER BY ${column})::float8 AS p75,
            count(*) FILTER (WHERE ${column} <= $2) AS good,
            count(*) FILTER (WHERE ${column} > $3) AS poor
     FROM "PageView"
     WHERE "createdAt" >= $1 AND ${column} IS NOT NULL`,
    from,
    good,
    poor,
  );
  const row = rows[0];
  const samples = n(row?.samples);
  const goodCount = n(row?.good);
  const poorCount = n(row?.poor);
  return {
    name,
    samples,
    p75: nOrNull(row?.p75),
    good: goodCount,
    needsImprovement: Math.max(0, samples - goodCount - poorCount),
    poor: poorCount,
  };
}

export async function getAnalyticsReport(days: RangeDays, now = new Date()): Promise<AnalyticsReport> {
  const from = istStartOfDay(now, days - 1);

  const breakdown = (column: "deviceType" | "browser" | "os" | "country" | "source" | "referrerHost", limit: number, notNull = false) =>
    prisma.$queryRawUnsafe<RawBreakdown>(
      `SELECT "${column}" AS label, count(*) AS sessions, count(DISTINCT "visitorId") AS visitors
       FROM "VisitorSession"
       WHERE "startedAt" >= $1 ${notNull ? `AND "${column}" IS NOT NULL` : ""}
       GROUP BY 1 ORDER BY 2 DESC LIMIT ${limit}`,
      from,
    );

  const [
    landingRows,
    topPageRows,
    exitRows,
    channelRows,
    sourceRows,
    referrerRows,
    campaignRows,
    deviceRows,
    browserRows,
    osRows,
    countryRows,
    cityRows,
    engagementRows,
    pageVitalRows,
    ...vitals
  ] = await Promise.all([
    prisma.$queryRaw<{ path: string; sessions: bigint; bounces: bigint; avg_sec: number | null }[]>`
      SELECT "entryPath" AS path, count(*) AS sessions,
             count(*) FILTER (WHERE "pageviews" <= 1 AND "durationSec" < ${BOUNCE_MAX_SECONDS}) AS bounces,
             avg("durationSec")::float8 AS avg_sec
      FROM "VisitorSession" WHERE "startedAt" >= ${from}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 15`,
    prisma.$queryRaw<{ path: string; views: bigint; visitors: bigint; avg_ms: number | null; avg_scroll: number | null }[]>`
      SELECT "path", count(*) AS views, count(DISTINCT "visitorId") AS visitors,
             avg("durationMs")::float8 AS avg_ms, avg("scrollDepth")::float8 AS avg_scroll
      FROM "PageView" WHERE "createdAt" >= ${from}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 20`,
    prisma.$queryRaw<{ path: string; sessions: bigint }[]>`
      SELECT "exitPath" AS path, count(*) AS sessions
      FROM "VisitorSession" WHERE "startedAt" >= ${from}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    prisma.$queryRaw<{ channel: string; sessions: bigint; visitors: bigint; new_visitors: bigint }[]>`
      SELECT "channel", count(*) AS sessions, count(DISTINCT "visitorId") AS visitors,
             count(DISTINCT "visitorId") FILTER (WHERE "isNewVisitor") AS new_visitors
      FROM "VisitorSession" WHERE "startedAt" >= ${from}
      GROUP BY 1 ORDER BY 2 DESC`,
    breakdown("source", 15),
    breakdown("referrerHost", 15, true),
    prisma.$queryRaw<{ source: string | null; medium: string | null; campaign: string | null; sessions: bigint; visitors: bigint }[]>`
      SELECT "utmSource" AS source, "utmMedium" AS medium, "utmCampaign" AS campaign,
             count(*) AS sessions, count(DISTINCT "visitorId") AS visitors
      FROM "VisitorSession"
      WHERE "startedAt" >= ${from} AND ("utmSource" IS NOT NULL OR "utmCampaign" IS NOT NULL)
      GROUP BY 1, 2, 3 ORDER BY 4 DESC LIMIT 15`,
    breakdown("deviceType", 5),
    breakdown("browser", 10),
    breakdown("os", 10),
    breakdown("country", 10),
    prisma.$queryRaw<{ label: string | null; sessions: bigint; visitors: bigint }[]>`
      SELECT concat_ws(', ', "city", "country") AS label, count(*) AS sessions, count(DISTINCT "visitorId") AS visitors
      FROM "VisitorSession" WHERE "startedAt" >= ${from} AND "city" IS NOT NULL
      GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    prisma.$queryRaw<{ avg_ms: number | null; avg_scroll: number | null }[]>`
      SELECT avg("durationMs")::float8 AS avg_ms, avg("scrollDepth")::float8 AS avg_scroll
      FROM "PageView" WHERE "createdAt" >= ${from}`,
    prisma.$queryRaw<{ path: string; samples: bigint; lcp: number | null; inp: number | null; cls: number | null }[]>`
      SELECT "path", count(*) AS samples,
             percentile_cont(0.75) WITHIN GROUP (ORDER BY "lcpMs")::float8 AS lcp,
             percentile_cont(0.75) WITHIN GROUP (ORDER BY "inpMs")::float8 AS inp,
             percentile_cont(0.75) WITHIN GROUP (ORDER BY "cls")::float8 AS cls
      FROM "PageView"
      WHERE "createdAt" >= ${from} AND ("lcpMs" IS NOT NULL OR "inpMs" IS NOT NULL OR "cls" IS NOT NULL)
      GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    vitalSummary("LCP", from),
    vitalSummary("INP", from),
    vitalSummary("CLS", from),
    vitalSummary("FCP", from),
    vitalSummary("TTFB", from),
  ]);

  const engagement = engagementRows[0];
  return {
    days,
    landingPages: landingRows.map((row) => {
      const sessions = n(row.sessions);
      return {
        path: row.path,
        sessions,
        bounceRate: sessions ? n(row.bounces) / sessions : 0,
        avgSessionSec: Math.round(n(row.avg_sec)),
      };
    }),
    topPages: topPageRows.map((row) => ({
      path: row.path,
      views: n(row.views),
      visitors: n(row.visitors),
      avgTimeSec: row.avg_ms === null ? null : Math.round(n(row.avg_ms) / 1000),
      avgScroll: row.avg_scroll === null ? null : Math.round(n(row.avg_scroll)),
    })),
    exitPages: exitRows.map((row) => ({ path: row.path, sessions: n(row.sessions) })),
    channels: channelRows.map((row) => ({
      channel: row.channel,
      sessions: n(row.sessions),
      visitors: n(row.visitors),
      newVisitors: n(row.new_visitors),
    })),
    sources: toBreakdown(sourceRows),
    referrers: toBreakdown(referrerRows),
    campaigns: campaignRows.map((row) => ({
      source: row.source ?? "—",
      medium: row.medium ?? "—",
      campaign: row.campaign ?? "—",
      sessions: n(row.sessions),
      visitors: n(row.visitors),
    })),
    devices: toBreakdown(deviceRows),
    browsers: toBreakdown(browserRows),
    os: toBreakdown(osRows),
    countries: toBreakdown(countryRows),
    cities: toBreakdown(cityRows),
    engagement: {
      avgTimeOnPageSec: engagement?.avg_ms == null ? null : Math.round(n(engagement.avg_ms) / 1000),
      avgScroll: engagement?.avg_scroll == null ? null : Math.round(n(engagement.avg_scroll)),
    },
    vitals,
    pageVitals: pageVitalRows.map((row) => ({
      path: row.path,
      samples: n(row.samples),
      lcp: nOrNull(row.lcp),
      inp: nOrNull(row.inp),
      cls: nOrNull(row.cls),
    })),
  };
}
