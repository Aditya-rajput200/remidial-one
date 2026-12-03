"use client";

import { AlertTriangle } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { inr, Tile } from "@/components/billing/format";
import { Card } from "@/components/billing/admin/ui";

type Overview = {
  totalCollectionsMinor: number;
  todayCollectionsMinor: number;
  monthCollectionsMinor: number;
  successfulPayments: number;
  pendingPayments: number;
  failedPayments: number;
  refundsMinor: number;
  outstandingMinor: number;
  outstandingCount: number;
  activeSubscriptions: number;
  expiringPackages: number;
  recognisedRevenueMinor: number;
  teacherEarnedMinor: number;
  platformCommissionMinor: number;
  deferredRevenueMinor: number;
  openIssues: Record<string, number>;
  gateway: { configured: boolean; webhook: boolean; testMode: boolean };
};

export function OverviewTab({ onOpen }: { onOpen: (tab: string) => void }) {
  const { data, error } = useApi<Overview>("/api/admin/billing/overview");
  if (error) return <p className="rounded-xl bg-error-soft px-4 py-3 text-sm text-error">{error}</p>;
  if (!data) return <SkeletonTable rows={3} cols={4} />;
  const critical = data.openIssues.CRITICAL ?? 0;
  const warnings = data.openIssues.WARNING ?? 0;

  return (
    <div className="flex flex-col gap-5">
      {!data.gateway.configured || !data.gateway.webhook ? (
        <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
          Razorpay is {data.gateway.configured ? "connected but the webhook secret is missing" : "not configured"}. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET.
        </p>
      ) : data.gateway.testMode ? (
        <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">Razorpay test mode — collections below are test transactions.</p>
      ) : null}
      {critical + warnings > 0 ? (
        <button type="button" onClick={() => onOpen("reconciliation")} className="flex items-center gap-2 rounded-xl bg-error-soft px-4 py-3 text-left text-sm text-error">
          <AlertTriangle className="h-4 w-4" /> {critical} critical and {warnings} warning reconciliation issue(s) need review →
        </button>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Total collections" value={inr(data.totalCollectionsMinor)} tone="lime" />
        <Tile label="Today" value={inr(data.todayCollectionsMinor)} />
        <Tile label="This month" value={inr(data.monthCollectionsMinor)} />
        <Tile label="Refunds" value={inr(data.refundsMinor)} />
        <Tile label="Successful payments" value={data.successfulPayments} />
        <Tile label="Pending payments" value={data.pendingPayments} />
        <Tile label="Failed / expired" value={data.failedPayments} />
        <Tile label="Outstanding fees" value={inr(data.outstandingMinor)} hint={`${data.outstandingCount} payment request(s)`} />
        <Tile label="Active weekly/monthly plans" value={data.activeSubscriptions} />
        <Tile label="Packages expiring in 7 days" value={data.expiringPackages} />
      </div>

      <Card title="Where the money stands">
        <p className="mb-3 text-sm text-muted">
          Collections are not platform revenue. Teaching revenue is recognised only when a class is delivered, then split with the teacher; the rest is prepaid by families
          and still owed as classes.
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile label="Recognised teaching revenue" value={inr(data.recognisedRevenueMinor)} hint="Delivered classes" />
          <Tile label="Teacher earnings (accrued)" value={inr(data.teacherEarnedMinor)} />
          <Tile label="Platform commission" value={inr(data.platformCommissionMinor)} hint="Before gateway & running costs" />
          <Tile label="Prepaid, not yet delivered" value={inr(data.deferredRevenueMinor)} hint="Collections − refunds − recognised" />
        </div>
        <p className="mt-3 text-xs text-muted-2">Gateway charges, salaries and other costs — and therefore profit — are tracked in Business &amp; Finance.</p>
      </Card>
    </div>
  );
}
