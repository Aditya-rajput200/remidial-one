import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";

/**
 * Email analytics from EmailMessageLog. Every number is a count of
 * provider-confirmed timestamps (sentAt from the API acceptance, everything
 * else from signed webhooks). Denominators:
 *   delivery rate    = delivered / sent
 *   open rate        = opened / delivered      (needs open tracking on the domain)
 *   click rate       = clicked / delivered
 *   bounce rate      = bounced / sent
 *   complaint rate   = complained / delivered
 *   unsubscribe rate = unsubscribed / delivered
 *   failure rate     = failed / attempted (sent + failed)
 */
export type Counts = {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  complained: number;
  unsubscribed: number;
  failed: number;
};

export type Rates = {
  deliveryRate: number | null;
  openRate: number | null;
  clickRate: number | null;
  bounceRate: number | null;
  complaintRate: number | null;
  unsubscribeRate: number | null;
  failureRate: number | null;
};

const ratio = (n: number, d: number) => (d > 0 ? n / d : null);

export function computeRates(c: Counts): Rates {
  return {
    deliveryRate: ratio(c.delivered, c.sent),
    openRate: ratio(c.opened, c.delivered),
    clickRate: ratio(c.clicked, c.delivered),
    bounceRate: ratio(c.bounced, c.sent),
    complaintRate: ratio(c.complained, c.delivered),
    unsubscribeRate: ratio(c.unsubscribed, c.delivered),
    failureRate: ratio(c.failed, c.sent + c.failed),
  };
}

type RawRow = { key: string | null; sent: bigint; delivered: bigint; opened: bigint; clicked: bigint; bounced: bigint; complained: bigint; unsubscribed: bigint; failed: bigint };

const toCounts = (r: RawRow): Counts => ({
  sent: Number(r.sent),
  delivered: Number(r.delivered),
  opened: Number(r.opened),
  clicked: Number(r.clicked),
  bounced: Number(r.bounced),
  complained: Number(r.complained),
  unsubscribed: Number(r.unsubscribed),
  failed: Number(r.failed),
});

const COUNTS_SQL = Prisma.sql`
  count(*) FILTER (WHERE m."sentAt" IS NOT NULL) AS sent,
  count(*) FILTER (WHERE m."deliveredAt" IS NOT NULL) AS delivered,
  count(*) FILTER (WHERE m."openedAt" IS NOT NULL) AS opened,
  count(*) FILTER (WHERE m."clickedAt" IS NOT NULL) AS clicked,
  count(*) FILTER (WHERE m."bouncedAt" IS NOT NULL) AS bounced,
  count(*) FILTER (WHERE m."complainedAt" IS NOT NULL) AS complained,
  count(*) FILTER (WHERE m."unsubscribedAt" IS NOT NULL) AS unsubscribed,
  count(*) FILTER (WHERE m.status = 'FAILED' AND m."sentAt" IS NULL) AS failed`;

export async function emailAnalytics(input: { from: Date; to: Date; audience?: string | null; source?: "campaign" | "automation" | null }) {
  const conds: Prisma.Sql[] = [Prisma.sql`m."createdAt" >= ${input.from}`, Prisma.sql`m."createdAt" < ${input.to}`];
  if (input.audience) conds.push(Prisma.sql`m.audience::text = ${input.audience}`);
  if (input.source === "campaign") conds.push(Prisma.sql`m."campaignId" IS NOT NULL`);
  if (input.source === "automation") conds.push(Prisma.sql`m."automationId" IS NOT NULL`);
  const where = Prisma.sql`WHERE ${Prisma.join(conds, " AND ")}`;
  const tz = process.env.PLATFORM_TIMEZONE || "Asia/Kolkata";

  const [totalRows, daily, monthly, byAudience, byTemplate] = await Promise.all([
    prisma.$queryRaw<RawRow[]>`SELECT NULL AS key, ${COUNTS_SQL} FROM "EmailMessageLog" m ${where}`,
    prisma.$queryRaw<RawRow[]>`
      SELECT to_char(m."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS key, ${COUNTS_SQL}
      FROM "EmailMessageLog" m ${where} GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<RawRow[]>`
      SELECT to_char(m."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz}, 'YYYY-MM') AS key, ${COUNTS_SQL}
      FROM "EmailMessageLog" m ${where} GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<RawRow[]>`SELECT m.audience::text AS key, ${COUNTS_SQL} FROM "EmailMessageLog" m ${where} GROUP BY 1 ORDER BY 2 DESC`,
    prisma.$queryRaw<RawRow[]>`SELECT m."templateId" AS key, ${COUNTS_SQL} FROM "EmailMessageLog" m ${where} GROUP BY 1 ORDER BY 2 DESC LIMIT 50`,
  ]);

  const templateIds = byTemplate.map((r) => r.key).filter((k): k is string => !!k);
  const templates = templateIds.length
    ? await prisma.emailTemplate.findMany({ where: { id: { in: templateIds } }, select: { id: true, name: true } })
    : [];
  const templateName = new Map(templates.map((t) => [t.id, t.name]));

  const totals = totalRows[0] ? toCounts(totalRows[0]) : toCounts({ key: null, sent: BigInt(0), delivered: BigInt(0), opened: BigInt(0), clicked: BigInt(0), bounced: BigInt(0), complained: BigInt(0), unsubscribed: BigInt(0), failed: BigInt(0) });
  const row = (r: RawRow, label?: string) => {
    const c = toCounts(r);
    return { key: r.key, label: label ?? r.key ?? "—", ...c, ...computeRates(c) };
  };
  return {
    totals: { ...totals, ...computeRates(totals) },
    daily: daily.map((r) => row(r)),
    monthly: monthly.map((r) => row(r)),
    byAudience: byAudience.map((r) => row(r)),
    byTemplate: byTemplate.map((r) => row(r, r.key ? (templateName.get(r.key) ?? "Deleted template") : "No template")),
    trackingNote:
      "Opens and clicks only count when open/click tracking is enabled for the sending domain in Resend. Apple Mail Privacy Protection can inflate opens.",
  };
}
