"use client";

import { IndianRupee } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { bpsToPercentLabel } from "@/lib/billing/money";
import { inr, shortDate, StatusPill, Tile } from "@/components/billing/format";

type View = {
  summary: {
    completedClasses: number;
    teachingHours: number;
    attributableRevenueMinor: number;
    teacherShareBps: number;
    earnedMinor: number;
    paidMinor: number;
    pendingMinor: number;
  };
  earnings: {
    id: string;
    kind: string;
    earnedAt: string;
    revenueMinor: number;
    teacherShareBps: number;
    teacherAmountMinor: number;
    settled: boolean;
    note: string | null;
    subject: string | null;
    student: string | null;
    minutes: number | null;
  }[];
  payouts: { id: string; payoutNumber: number; status: string; amountMinor: number; periodMonth: string; paidAt: string | null; reference: string | null }[];
};

/**
 * A teacher's own earnings. Each completed class earns its share of the
 * revenue allocated to that class — never the whole package up front.
 */
export default function MentorEarningsPage() {
  const { data, error } = useApi<View>("/api/teacher/earnings");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Earnings" description="What each completed class earned you, and what has been paid out." />
      {error ? <p className="rounded-xl bg-error-soft px-4 py-3 text-sm text-error">{error}</p> : null}
      {!data && !error ? <SkeletonList rows={3} /> : null}
      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Earned" value={inr(data.summary.earnedMinor)} tone="lime" hint={`${bpsToPercentLabel(data.summary.teacherShareBps)} of class revenue`} />
            <Tile label="Paid out" value={inr(data.summary.paidMinor)} />
            <Tile label="Pending" value={inr(Math.max(0, data.summary.pendingMinor))} />
            <Tile label="Completed classes" value={data.summary.completedClasses} hint={`${data.summary.teachingHours} teaching hours`} />
          </div>
          <p className="text-xs text-muted">
            Revenue from your completed classes: {inr(data.summary.attributableRevenueMinor)}. Your share is fixed for each class at the rate in force when you taught it.
          </p>

          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="font-semibold text-ink">Class earnings</h2>
            {data.earnings.length === 0 ? (
              <EmptyState icon={IndianRupee} title="No earnings yet" description="Earnings appear as soon as you file a completed class's report." />
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-left text-xs text-muted-2">
                    <tr>
                      <th className="py-2 font-medium">Class</th>
                      <th className="py-2 font-medium">Student</th>
                      <th className="py-2 text-right font-medium">Class revenue</th>
                      <th className="py-2 text-right font-medium">Your share</th>
                      <th className="py-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.earnings.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2">
                          <div className="text-ink">{e.subject ?? (e.kind === "ADJUSTMENT" ? "Adjustment" : "—")}</div>
                          <div className="text-xs text-muted">{shortDate(e.earnedAt)}{e.minutes ? ` · ${e.minutes} min` : ""}{e.kind === "REVERSAL" ? " · reversed" : ""}</div>
                        </td>
                        <td className="py-2 text-muted">{e.student ?? "—"}</td>
                        <td className="py-2 text-right">{inr(e.revenueMinor)}</td>
                        <td className="py-2 text-right font-semibold text-ink">
                          {inr(e.teacherAmountMinor)} <span className="text-xs font-normal text-muted">({bpsToPercentLabel(e.teacherShareBps)})</span>
                        </td>
                        <td className="py-2 text-right">{e.settled ? <StatusPill status="PAID" /> : <StatusPill status="PENDING" />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="font-semibold text-ink">Payouts</h2>
            {data.payouts.length === 0 ? (
              <p className="mt-2 text-sm text-muted-2">No payouts yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border text-sm">
                {data.payouts.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      PO-{String(p.payoutNumber).padStart(5, "0")} · {p.periodMonth}
                      {p.reference ? <span className="text-muted"> · ref {p.reference}</span> : null}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-semibold">{inr(p.amountMinor)}</span>
                      <StatusPill status={p.status} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
