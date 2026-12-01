"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, BarChart3, CheckCircle2, XCircle } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { DetailSection, Facts } from "@/components/admin/leads/LeadUi";
import { VisitorOverviewPanel } from "@/components/admin/analytics/VisitorOverviewPanel";
import { VIZ, formatDuration, formatPercent, formatVital } from "@/components/admin/analytics/format";
import { CHANNEL_LABEL, rateVital, type Channel, type VitalName } from "@/lib/analytics/visitors/classify";
import type { RangeDays } from "@/lib/analytics/visitors/dates";
import type { AnalyticsReport, BreakdownRow, VitalSummary } from "@/lib/analytics/visitors/queries";

const fmt = (value: number) => value.toLocaleString("en-IN");

/** Ranked horizontal bars: label + value as text, one hue, bar length = share of the top row. */
function BarList({ rows, valueLabel = "visits" }: { rows: { label: string; value: number; hint?: string }[]; valueLabel?: string }) {
  if (!rows.length) return <p className="text-sm text-muted">No data in this range.</p>;
  const max = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((row) => (
        <li key={row.label} className="flex flex-col gap-1" title={`${row.label}: ${fmt(row.value)} ${valueLabel}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">{row.label}</span>
            <span className="shrink-0 tabular-nums text-ink">
              {fmt(row.value)}
              {row.hint ? <span className="ml-1.5 text-xs text-muted-2">{row.hint}</span> : null}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-surface">
            <div
              className="h-1.5 rounded-full"
              style={{ width: `${Math.max(2, (row.value / max) * 100)}%`, backgroundColor: VIZ.bar }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

const breakdownRows = (rows: BreakdownRow[]) =>
  rows.map((row) => ({ label: row.label, value: row.sessions, hint: `${fmt(row.visitors)} visitors` }));

function DataTable({ head, rows, empty = "No data in this range." }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div className="-mx-5 overflow-x-auto sm:-mx-6">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-2">
            {head.map((h, i) => (
              <th key={h} className={i === 0 ? "px-5 py-2 font-medium sm:px-6" : "px-3 py-2 text-right font-medium last:pr-5 sm:last:pr-6"}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, r) => (
            <tr key={r} className="border-b border-border last:border-0">
              {cells.map((cell, i) => (
                <td
                  key={i}
                  className={
                    i === 0
                      ? "max-w-[280px] truncate px-5 py-2.5 text-ink sm:px-6"
                      : "px-3 py-2.5 text-right tabular-nums text-ink last:pr-5 sm:last:pr-6"
                  }
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const RATING = {
  good: { label: "Good", color: VIZ.good, Icon: CheckCircle2 },
  "needs-improvement": { label: "Needs work", color: VIZ.warning, Icon: AlertTriangle },
  poor: { label: "Poor", color: VIZ.critical, Icon: XCircle },
} as const;

const VITAL_INFO: Record<VitalName, string> = {
  LCP: "Largest Contentful Paint — how fast the main content shows",
  INP: "Interaction to Next Paint — how fast taps and clicks respond",
  CLS: "Cumulative Layout Shift — how much the page jumps while loading",
  FCP: "First Contentful Paint — first text or image on screen",
  TTFB: "Time to First Byte — server response time",
};

function VitalCard({ vital }: { vital: VitalSummary }) {
  const rating = vital.p75 === null ? null : RATING[rateVital(vital.name, vital.p75)];
  const total = vital.samples || 1;
  const segments = [
    { key: "good", value: vital.good, ...RATING.good },
    { key: "ni", value: vital.needsImprovement, ...RATING["needs-improvement"] },
    { key: "poor", value: vital.poor, ...RATING.poor },
  ];
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-ink">{vital.name}</p>
          <p className="text-xs text-muted">{VITAL_INFO[vital.name]}</p>
        </div>
      </div>
      <div className="flex items-baseline gap-2">
        <p className="text-2xl font-semibold tracking-tight text-ink">{formatVital(vital.name, vital.p75)}</p>
        <span className="text-xs text-muted-2">p75</span>
        {rating ? (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-ink">
            <rating.Icon className="h-3.5 w-3.5" style={{ color: rating.color }} aria-hidden />
            {rating.label}
          </span>
        ) : null}
      </div>
      {vital.samples ? (
        <>
          <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {segments
              .filter((s) => s.value > 0)
              .map((s) => (
                <div key={s.key} className="h-2" style={{ width: `${(s.value / total) * 100}%`, backgroundColor: s.color }} />
              ))}
          </div>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {segments.map((s) => (
              <li key={s.key} className="inline-flex items-center gap-1">
                <s.Icon className="h-3 w-3" style={{ color: s.color }} aria-hidden />
                {s.label} <span className="font-medium text-ink tabular-nums">{formatPercent(s.value / total)}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-2">{fmt(vital.samples)} page loads measured</p>
        </>
      ) : (
        <p className="text-xs text-muted">No measurements yet.</p>
      )}
    </div>
  );
}

function VitalCell({ name, value }: { name: VitalName; value: number | null }) {
  if (value === null) return <span className="text-muted-2">—</span>;
  const rating = RATING[rateVital(name, value)];
  return (
    <span className="inline-flex items-center justify-end gap-1">
      <rating.Icon className="h-3.5 w-3.5" style={{ color: rating.color }} aria-label={rating.label} />
      {formatVital(name, value)}
    </span>
  );
}

function Report({ report }: { report: AnalyticsReport }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <DetailSection title="Top landing pages">
          <p className="-mt-2 mb-3 text-xs text-muted">The first page of each visit — where traffic enters the site.</p>
          <DataTable
            head={["Page", "Visits", "Bounce", "Avg visit"]}
            rows={report.landingPages.map((row) => [
              <span key="p" title={row.path}>{row.path}</span>,
              fmt(row.sessions),
              formatPercent(row.bounceRate),
              formatDuration(row.avgSessionSec),
            ])}
          />
        </DetailSection>
        <DetailSection title="Most viewed pages">
          <p className="-mt-2 mb-3 text-xs text-muted">All pageviews, with visible time on page and how far people scroll.</p>
          <DataTable
            head={["Page", "Views", "Visitors", "Avg time", "Scroll"]}
            rows={report.topPages.map((row) => [
              <span key="p" title={row.path}>{row.path}</span>,
              fmt(row.views),
              fmt(row.visitors),
              formatDuration(row.avgTimeSec),
              row.avgScroll === null ? "—" : `${row.avgScroll}%`,
            ])}
          />
        </DetailSection>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <DetailSection title="Channels">
          <BarList
            rows={report.channels.map((row) => ({
              label: CHANNEL_LABEL[row.channel as Channel] ?? row.channel,
              value: row.sessions,
              hint: `${fmt(row.newVisitors)} new`,
            }))}
          />
        </DetailSection>
        <DetailSection title="Sources">
          <BarList rows={breakdownRows(report.sources)} />
        </DetailSection>
        <DetailSection title="Referring sites">
          <BarList rows={breakdownRows(report.referrers)} />
        </DetailSection>
      </div>

      <DetailSection title="UTM campaigns">
        <DataTable
          head={["Campaign", "Source", "Medium", "Visits", "Visitors"]}
          rows={report.campaigns.map((row) => [row.campaign, row.source, row.medium, fmt(row.sessions), fmt(row.visitors)])}
          empty="No tagged campaign traffic in this range. Add utm_source / utm_medium / utm_campaign to ad and social links to see them here."
        />
      </DetailSection>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <DetailSection title="Devices">
          <BarList rows={breakdownRows(report.devices).map((r) => ({ ...r, label: r.label.charAt(0).toUpperCase() + r.label.slice(1) }))} />
        </DetailSection>
        <DetailSection title="Browsers">
          <BarList rows={breakdownRows(report.browsers)} />
        </DetailSection>
        <DetailSection title="Operating systems">
          <BarList rows={breakdownRows(report.os)} />
        </DetailSection>
        <DetailSection title="Countries">
          <BarList rows={breakdownRows(report.countries)} />
        </DetailSection>
        <DetailSection title="Cities">
          <BarList rows={breakdownRows(report.cities)} />
        </DetailSection>
        <DetailSection title="Exit pages">
          <BarList rows={report.exitPages.map((row) => ({ label: row.path, value: row.sessions }))} />
        </DetailSection>
      </div>

      <DetailSection title="User experience">
        <div className="mb-4">
          <Facts
            items={[
              { label: "Avg visible time on a page", value: formatDuration(report.engagement.avgTimeOnPageSec) },
              { label: "Avg scroll depth", value: report.engagement.avgScroll === null ? "—" : `${report.engagement.avgScroll}%` },
            ]}
          />
        </div>
        <p className="mb-3 text-xs text-muted">
          Core Web Vitals from real visitors&apos; page loads (75th percentile, Google&apos;s ranking threshold).
        </p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {report.vitals.map((vital) => (
            <VitalCard key={vital.name} vital={vital} />
          ))}
        </div>
        <h3 className="mb-2 mt-6 text-sm font-semibold text-ink">Web Vitals by page (most-measured pages)</h3>
        <DataTable
          head={["Page", "Loads", "LCP", "INP", "CLS"]}
          rows={report.pageVitals.map((row) => [
            <span key="p" title={row.path}>{row.path}</span>,
            fmt(row.samples),
            <VitalCell key="lcp" name="LCP" value={row.lcp} />,
            <VitalCell key="inp" name="INP" value={row.inp} />,
            <VitalCell key="cls" name="CLS" value={row.cls} />,
          ])}
        />
      </DetailSection>
    </div>
  );
}

export default function AdminAnalyticsPage() {
  const perms = usePermissions();
  const canRead = perms.can("analytics.read");
  const [days, setDays] = useState<RangeDays>(30);
  const { data: report, error } = useApi<AnalyticsReport>(canRead ? `/api/admin/analytics/report?days=${days}` : null, {
    keepPreviousData: true,
  });

  if (perms.loaded && !canRead) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No access"
        description="Website analytics needs the “analytics.read” permission. Ask a Super Admin to grant it."
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Website analytics"
        description="Who visits the public site, where they come from, what they read and how fast it feels. Recorded first-party; visitors with Do-Not-Track, Global Privacy Control or an opt-out are never counted."
      />
      {canRead ? <VisitorOverviewPanel days={days} onDaysChange={setDays} /> : null}
      {error && !report ? (
        <p className="rounded-2xl border border-border bg-white p-5 text-sm text-muted">Couldn&apos;t load the report: {error}</p>
      ) : report ? (
        <Report report={report} />
      ) : (
        <SkeletonTable rows={6} cols={4} />
      )}
    </div>
  );
}
