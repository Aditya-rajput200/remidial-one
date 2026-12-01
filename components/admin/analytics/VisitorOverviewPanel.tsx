"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowRight, Clock, Eye, MousePointerClick, UserPlus, Users } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { StatCard } from "@/components/dashboard/StatCard";
import { SkeletonStatCards } from "@/components/dashboard/DashboardSkeletons";
import { DetailSection, Segmented } from "@/components/admin/leads/LeadUi";
import type { RangeDays } from "@/lib/analytics/visitors/dates";
import type { VisitorOverview } from "@/lib/analytics/visitors/queries";
import { VIZ, formatDuration, formatPercent } from "@/components/admin/analytics/format";

const ChartSkeleton = () => <div className="h-full w-full animate-pulse rounded-xl bg-surface" />;
const DailyVisitsChart = dynamic(
  () => import("@/components/admin/analytics/VisitorCharts").then((m) => m.DailyVisitsChart),
  { ssr: false, loading: ChartSkeleton },
);
const NewReturningChart = dynamic(
  () => import("@/components/admin/analytics/VisitorCharts").then((m) => m.NewReturningChart),
  { ssr: false, loading: ChartSkeleton },
);

export const RANGE_SEGMENTS: { key: `${RangeDays}`; label: string }[] = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "90", label: "90 days" },
];

function LegendKey({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} aria-hidden />
      {label}
      <span className="font-semibold text-ink tabular-nums">{value.toLocaleString("en-IN")}</span>
    </span>
  );
}

/**
 * Website visitors: headline tiles + daily visits + new vs returning, for a
 * 7/30/90-day range. Shared by the admin Overview and /admin/analytics.
 */
export function VisitorOverviewPanel({
  days,
  onDaysChange,
  showReportLink = false,
}: {
  days: RangeDays;
  onDaysChange: (days: RangeDays) => void;
  showReportLink?: boolean;
}) {
  const { data, error } = useApi<VisitorOverview>(`/api/admin/analytics/overview?days=${days}`, {
    keepPreviousData: true,
  });

  const rangeLabel = `last ${days} days`;
  const empty = data && data.totals.sessions === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink sm:text-lg">Website visitors</h2>
          <p className="text-sm text-muted">Marketing-site traffic, recorded first-party. Days are in IST.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            value={`${days}` as `${RangeDays}`}
            options={RANGE_SEGMENTS}
            onChange={(key) => onDaysChange(Number(key) as RangeDays)}
          />
          {showReportLink ? (
            <Link
              href="/admin/analytics"
              className="inline-flex items-center gap-1 text-sm font-medium text-ink underline-offset-4 hover:underline"
            >
              Full analytics <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>

      {error && !data ? (
        <p className="rounded-2xl border border-border bg-white p-5 text-sm text-muted">Couldn&apos;t load visitor data: {error}</p>
      ) : !data ? (
        <SkeletonStatCards count={5} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              icon={Users}
              value={data.today.visitors.toLocaleString("en-IN")}
              label="Visitors today"
              hint={`${data.today.sessions.toLocaleString("en-IN")} visits today`}
            />
            <StatCard
              icon={UserPlus}
              value={data.totals.newVisitors.toLocaleString("en-IN")}
              label={`New visitors (${days}d)`}
              hint={`${data.today.newVisitors.toLocaleString("en-IN")} today · ${data.totals.visitors.toLocaleString("en-IN")} unique in total`}
            />
            <StatCard
              icon={Eye}
              value={data.totals.sessions.toLocaleString("en-IN")}
              label={`Visits (${days}d)`}
              hint={`${data.totals.pageviews.toLocaleString("en-IN")} pageviews · ${data.totals.pagesPerSession.toFixed(1)} per visit`}
            />
            <StatCard icon={Clock} value={formatDuration(data.totals.avgSessionSec)} label="Avg visit duration" hint={rangeLabel} />
            <StatCard
              icon={MousePointerClick}
              value={formatPercent(data.totals.bounceRate)}
              label="Bounce rate"
              hint="One page, under 10 seconds"
            />
          </div>

          {empty ? (
            <p className="rounded-2xl border border-dashed border-border-strong bg-surface p-5 text-sm text-muted">
              No visits recorded in the {rangeLabel} yet. Visits appear here once people browse the public site (visitors
              with Do-Not-Track or Global Privacy Control on are never counted).
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <DetailSection title="Daily visits">
                <div className="h-64" role="img" aria-label={`Daily visits over the ${rangeLabel}`}>
                  <DailyVisitsChart data={data.series} />
                </div>
              </DetailSection>
              <DetailSection
                title="New vs returning visitors"
                action={
                  <div className="flex flex-wrap gap-3">
                    <LegendKey color={VIZ.newVisitors} label="New" value={data.totals.newVisitors} />
                    <LegendKey
                      color={VIZ.returning}
                      label="Returning"
                      value={Math.max(0, data.totals.visitors - data.totals.newVisitors)}
                    />
                  </div>
                }
              >
                <div className="h-64" role="img" aria-label={`New and returning visitors per day over the ${rangeLabel}`}>
                  <NewReturningChart data={data.series} />
                </div>
              </DetailSection>
            </div>
          )}
        </>
      )}
    </div>
  );
}
