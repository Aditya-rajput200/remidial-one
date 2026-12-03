import "server-only";
import type { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { FinanceNotFoundError, FinanceValidationError } from "@/lib/finance/errors";
import { assertPeriodsOpen } from "@/lib/finance/periodLock";
import { getFinancePolicy } from "@/lib/finance/policy.server";
import { attributeCampaign, marketingKpis, type AttributionPayment } from "@/lib/finance/marketing";
import { CAPTURED_STATUSES } from "@/lib/finance/engine";
import { dateColumnToKey, keyToDateColumn, type DateRange } from "@/lib/finance/periods";
import type { campaignMetricSchema, campaignSchema } from "@/lib/finance/validation";
import type { AttributionInput } from "@/lib/validation/leads";

/**
 * Two kinds of marketing numbers, never mixed silently:
 * - TRACKED: proven by our own records — leads with a LeadAttribution to the
 *   campaign, and the captured payments of the students those leads became.
 * - REPORTED: typed in or imported from the ad platform (impressions, clicks,
 *   platform-counted leads), tagged MANUAL / IMPORT / API.
 * KPIs use tracked leads/customers when a campaign has any; otherwise they
 * fall back to reported numbers and the row is flagged "reported".
 * Spend is ALWAYS the campaign's linked BusinessExpense rows — the same rupees
 * as the marketing expense line, never entered twice.
 */

export const CHANNEL_LABEL: Record<string, string> = {
  META_ADS: "Meta Ads",
  GOOGLE_ADS: "Google Ads",
  INSTAGRAM_ORGANIC: "Instagram (organic)",
  FACEBOOK_ORGANIC: "Facebook (organic)",
  SEO: "SEO",
  WEBSITE: "Website",
  YOUTUBE: "YouTube",
  INFLUENCER: "Influencer",
  REFERRAL: "Referral",
  WHATSAPP: "WhatsApp",
  OFFLINE: "Offline",
  OTHER: "Other",
};

function serializeCampaign(c: Awaited<ReturnType<typeof prisma.marketingCampaign.findFirstOrThrow>>) {
  return { ...c, startDate: dateColumnToKey(c.startDate), endDate: c.endDate ? dateColumnToKey(c.endDate) : null, createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString() };
}

export async function listCampaigns() {
  const rows = await prisma.marketingCampaign.findMany({ orderBy: [{ status: "asc" }, { startDate: "desc" }] });
  return rows.map(serializeCampaign);
}

export async function saveCampaign(actorId: string, input: z.infer<typeof campaignSchema>, id?: string) {
  if (input.endDate && input.endDate < input.startDate) throw new FinanceValidationError("The end date is before the start date.");
  const before = id ? await prisma.marketingCampaign.findUnique({ where: { id } }) : null;
  if (id && !before) throw new FinanceNotFoundError("Campaign not found");
  const policy = await getFinancePolicy();
  const data = {
    name: input.name,
    channel: input.channel,
    objective: input.objective,
    utmCampaign: input.utmCampaign,
    startDate: keyToDateColumn(input.startDate),
    endDate: input.endDate ? keyToDateColumn(input.endDate) : null,
    budgetMinor: input.budgetMinor ?? null,
    status: input.status,
    attributionWindowDays: input.attributionWindowDays ?? before?.attributionWindowDays ?? policy.attributionWindowDays,
    notes: input.notes,
  };
  const row = id ? await prisma.marketingCampaign.update({ where: { id }, data }) : await prisma.marketingCampaign.create({ data: { ...data, createdById: actorId } });
  // A new or changed UTM code picks up leads that already arrived with it.
  if (row.utmCampaign) {
    await prisma.leadAttribution.updateMany({ where: { utmCampaign: row.utmCampaign, campaignId: null }, data: { campaignId: row.id, attributedBy: "auto" } });
  }
  await recordAuditLog({ actorId, action: id ? "finance.campaign.update" : "finance.campaign.create", resourceType: "MarketingCampaign", resourceId: row.id, metadata: { before, after: data } });
  return serializeCampaign(row);
}

export async function upsertCampaignMetric(actorId: string, campaignId: string, input: z.infer<typeof campaignMetricSchema>) {
  await assertPeriodsOpen(input.metricDate.slice(0, 7));
  const exists = await prisma.marketingCampaign.findUnique({ where: { id: campaignId }, select: { id: true } });
  if (!exists) throw new FinanceNotFoundError("Campaign not found");
  const metricDate = keyToDateColumn(input.metricDate);
  const { metricDate: _ignored, dataSource, ...values } = input;
  void _ignored;
  const row = await prisma.marketingCampaignMetric.upsert({
    where: { campaignId_metricDate_dataSource: { campaignId, metricDate, dataSource } },
    create: { campaignId, metricDate, dataSource, ...values, createdById: actorId },
    update: values,
  });
  await recordAuditLog({ actorId, action: "finance.campaign.metric", resourceType: "MarketingCampaignMetric", resourceId: row.id, metadata: { campaignId, ...input } });
  return row;
}

/**
 * Called at lead intake (best effort, never blocks the lead): stores the
 * first/last-touch attribution and links the campaign when utm_campaign
 * matches one. Fails quietly before the finance migration is applied.
 */
export async function recordLeadAttribution(leadId: string, attr: AttributionInput | undefined) {
  if (!attr) return;
  try {
    const utmCampaign = attr.utmCampaign?.trim().toLowerCase() || null;
    const campaign = utmCampaign ? await prisma.marketingCampaign.findUnique({ where: { utmCampaign }, select: { id: true } }) : null;
    const data = {
      campaignId: campaign?.id ?? null,
      attributedBy: campaign ? "auto" : null,
      firstTouchSource: attr.firstSource ?? null,
      firstLandingPage: attr.firstLandingPage ?? null,
      // The client tracker records first touch only; last touch is the page
      // the lead converted on until a last-touch source is captured.
      lastTouchSource: attr.conversionPage ? `page:${attr.conversionPage}` : null,
      conversionPage: attr.conversionPage ?? null,
      utmSource: attr.utmSource ?? null,
      utmMedium: attr.utmMedium ?? null,
      utmCampaign,
      utmContent: attr.utmContent ?? null,
      utmTerm: attr.utmTerm ?? null,
    };
    // First touch is kept from the first submission; last touch is refreshed.
    await prisma.leadAttribution.upsert({
      where: { leadId },
      create: { leadId, ...data },
      update: { lastTouchSource: data.lastTouchSource, conversionPage: data.conversionPage, ...(campaign ? { campaignId: campaign.id, attributedBy: "auto" } : {}) },
    });
  } catch (error) {
    console.error("[finance] lead attribution not recorded", error);
  }
}

export async function setLeadCampaign(actorId: string, leadId: string, campaignId: string | null) {
  const lead = await prisma.counsellingRequest.findUnique({ where: { id: leadId }, select: { id: true } });
  if (!lead) throw new FinanceNotFoundError("Lead not found");
  const row = await prisma.leadAttribution.upsert({
    where: { leadId },
    create: { leadId, campaignId, attributedBy: actorId },
    update: { campaignId, attributedBy: actorId },
  });
  await recordAuditLog({ actorId, action: "finance.lead.attribution", resourceType: "CounsellingRequest", resourceId: leadId, metadata: { campaignId } });
  return row;
}

type ChannelRow = {
  key: string;
  label: string;
  spendMinor: number;
  leads: number;
  qualifiedLeads: number;
  demosBooked: number;
  demosCompleted: number;
  newPayingCustomers: number;
  attributedRevenueMinor: number;
};

export async function marketingAnalytics(range: DateRange) {
  const policy = await getFinancePolicy();
  const platformShareBps = 10_000 - policy.referenceTeacherShareBps;
  const fromD = keyToDateColumn(range.fromKey);
  const toD = keyToDateColumn(range.toKey);

  const [campaigns, spendRows, metricRows, leads] = await Promise.all([
    prisma.marketingCampaign.findMany(),
    prisma.businessExpense.groupBy({
      by: ["campaignId"],
      where: { status: "POSTED", isPlanned: false, expenseDate: { gte: fromD, lte: toD } },
      _sum: { amountMinor: true, taxMinor: true },
    }),
    prisma.marketingCampaignMetric.groupBy({
      by: ["campaignId", "dataSource"],
      where: { metricDate: { gte: fromD, lte: toD } },
      _sum: { impressions: true, clicks: true, leads: true, qualifiedLeads: true, demosBooked: true, demosCompleted: true, payingCustomers: true, attributedRevenueMinor: true },
    }),
    // Every attributed lead created before the range end (a lead from an
    // earlier month can still convert inside this range).
    prisma.leadAttribution.findMany({
      where: { campaignId: { not: null }, lead: { createdAt: { lt: range.to } } },
      select: {
        campaignId: true,
        lead: { select: { createdAt: true, stage: true, convertedStudentId: true, demos: { select: { status: true } } } },
      },
    }),
  ]);
  const taxAsCost = policy.expenseTaxTreatment === "COST";
  const spendBy = new Map(spendRows.map((s) => [s.campaignId, (s._sum.amountMinor ?? 0) + (taxAsCost ? (s._sum.taxMinor ?? 0) : 0)]));
  const unlinkedMarketing = await prisma.businessExpense.aggregate({
    where: { status: "POSTED", isPlanned: false, campaignId: null, expenseDate: { gte: fromD, lte: toD }, category: { budgetGroup: "MARKETING" } },
    _sum: { amountMinor: true, taxMinor: true },
  });

  const studentIds = [...new Set(leads.map((l) => l.lead.convertedStudentId).filter((v): v is string => Boolean(v)))];
  const payments = await prisma.payment.findMany({
    where: { status: { in: [...CAPTURED_STATUSES] }, studentPackage: { studentId: { in: studentIds } } },
    select: { amountMinor: true, capturedAt: true, verifiedAt: true, refundedMinor: true, refunds: { where: { status: "PROCESSED" }, select: { amountMinor: true } }, studentPackage: { select: { studentId: true } } },
  });
  const byStudent = new Map<string, AttributionPayment[]>();
  for (const p of payments) {
    const sid = p.studentPackage!.studentId;
    const refunded = p.refunds.length ? p.refunds.reduce((s, r) => s + r.amountMinor, 0) : (p.refundedMinor ?? 0);
    const list = byStudent.get(sid) ?? [];
    list.push({ studentId: sid, paidAt: p.capturedAt ?? p.verifiedAt ?? new Date(0), netMinor: p.amountMinor - refunded });
    byStudent.set(sid, list);
  }

  const inRangeLead = (d: Date) => d >= range.from && d < range.to;
  const campaignRows = campaigns.map((c) => {
    const mine = leads.filter((l) => l.campaignId === c.id);
    const created = mine.filter((l) => inRangeLead(l.lead.createdAt));
    const attribution = attributeCampaign(
      mine.map((l) => ({ leadCreatedAt: l.lead.createdAt, studentId: l.lead.convertedStudentId })),
      byStudent,
      c.attributionWindowDays,
      range.from,
      range.to,
    );
    const reported = metricRows.filter((m) => m.campaignId === c.id);
    const rsum = (k: keyof (typeof reported)[number]["_sum"]) => reported.reduce((s, m) => s + (m._sum[k] ?? 0), 0);
    const tracked = created.length > 0 || attribution.newPayingCustomers > 0;
    const leadsCount = tracked ? created.length : rsum("leads");
    const customers = tracked ? attribution.newPayingCustomers : rsum("payingCustomers");
    const revenue = tracked ? attribution.attributedRevenueMinor : rsum("attributedRevenueMinor");
    const spend = spendBy.get(c.id) ?? 0;
    const row = {
      id: c.id,
      name: c.name,
      channel: c.channel,
      channelLabel: CHANNEL_LABEL[c.channel],
      status: c.status,
      utmCampaign: c.utmCampaign,
      budgetMinor: c.budgetMinor,
      startDate: dateColumnToKey(c.startDate),
      endDate: c.endDate ? dateColumnToKey(c.endDate) : null,
      attributionWindowDays: c.attributionWindowDays,
      dataBasis: tracked ? "tracked" : reported.length ? "reported" : "none",
      reportedSources: [...new Set(reported.map((r) => r.dataSource))],
      spendMinor: spend,
      impressions: rsum("impressions"),
      clicks: rsum("clicks"),
      leads: leadsCount,
      qualifiedLeads: tracked ? created.filter((l) => l.lead.stage !== "NEW_INQUIRY" && l.lead.stage !== "LOST").length : rsum("qualifiedLeads"),
      demosBooked: tracked ? created.filter((l) => l.lead.demos.length > 0).length : rsum("demosBooked"),
      demosCompleted: tracked ? created.filter((l) => l.lead.demos.some((d) => d.status === "COMPLETED")).length : rsum("demosCompleted"),
      newPayingCustomers: customers,
      attributedRevenueMinor: revenue,
      ...marketingKpis({ spendMinor: spend, leads: leadsCount, newPayingCustomers: customers, attributedRevenueMinor: revenue, platformShareBps }),
    };
    return row;
  });

  const channels = new Map<string, ChannelRow>();
  for (const r of campaignRows) {
    const ch = channels.get(r.channel) ?? { key: r.channel, label: r.channelLabel, spendMinor: 0, leads: 0, qualifiedLeads: 0, demosBooked: 0, demosCompleted: 0, newPayingCustomers: 0, attributedRevenueMinor: 0 };
    ch.spendMinor += r.spendMinor;
    ch.leads += r.leads;
    ch.qualifiedLeads += r.qualifiedLeads;
    ch.demosBooked += r.demosBooked;
    ch.demosCompleted += r.demosCompleted;
    ch.newPayingCustomers += r.newPayingCustomers;
    ch.attributedRevenueMinor += r.attributedRevenueMinor;
    channels.set(r.channel, ch);
  }
  const channelRows = [...channels.values()].map((c) => ({ ...c, ...marketingKpis({ ...c, platformShareBps }) })).sort((a, b) => b.spendMinor - a.spendMinor);

  const unlinkedSpend = (unlinkedMarketing._sum.amountMinor ?? 0) + (taxAsCost ? (unlinkedMarketing._sum.taxMinor ?? 0) : 0);
  const totals = channelRows.reduce(
    (t, c) => ({
      spendMinor: t.spendMinor + c.spendMinor,
      leads: t.leads + c.leads,
      qualifiedLeads: t.qualifiedLeads + c.qualifiedLeads,
      demosBooked: t.demosBooked + c.demosBooked,
      demosCompleted: t.demosCompleted + c.demosCompleted,
      newPayingCustomers: t.newPayingCustomers + c.newPayingCustomers,
      attributedRevenueMinor: t.attributedRevenueMinor + c.attributedRevenueMinor,
    }),
    { spendMinor: unlinkedSpend, leads: 0, qualifiedLeads: 0, demosBooked: 0, demosCompleted: 0, newPayingCustomers: 0, attributedRevenueMinor: 0 },
  );
  const allLeadsInRange = await prisma.counsellingRequest.count({ where: { createdAt: { gte: range.from, lt: range.to }, leadType: { not: "TEACHER" } } });

  const ranked = campaignRows.filter((c) => c.spendMinor > 0);
  return {
    totals: { ...totals, ...marketingKpis({ ...totals, platformShareBps }) },
    unlinkedMarketingSpendMinor: unlinkedSpend,
    allLeadsInRange,
    unattributedLeads: Math.max(0, allLeadsInRange - campaignRows.reduce((s, c) => s + (c.dataBasis === "tracked" ? c.leads : 0), 0)),
    campaigns: campaignRows,
    channels: channelRows,
    best: [...ranked].filter((c) => c.roas !== null).sort((a, b) => (b.roas ?? 0) - (a.roas ?? 0)).slice(0, 3).map((c) => c.id),
    poor: [...ranked].filter((c) => c.newPayingCustomers === 0 || (c.roiPct !== null && c.roiPct < 0)).sort((a, b) => b.spendMinor - a.spendMinor).slice(0, 3).map((c) => c.id),
    definitions: {
      cpl: "Spend ÷ leads",
      cac: "Acquisition spend ÷ new paying customers (each student counted once, first payment inside the attribution window)",
      roas: "Attributed net collections ÷ spend",
      roi: "(Platform share of attributed collections − spend) ÷ spend × 100",
      attribution: "First-touch: a lead belongs to the campaign whose utm_campaign it arrived with (or that staff assigned). Revenue counts only payments inside the campaign's attribution window, net of refunds.",
    },
  };
}
