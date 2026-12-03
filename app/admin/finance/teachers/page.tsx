"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { useUrlState } from "@/lib/client/useUrlState";
import type { teacherList } from "@/lib/finance/teachers";
import { CreatePayoutDrawer, PAYOUT_NEXT, PayoutStatusDrawer, type Payout } from "@/components/admin/finance/PayoutDrawers";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { Badge, DataTable, ErrorCard, fmtDate, fmtValue, KpiCard, PageSkeleton, Panel, PrimaryButton, Segmented, SelectInput } from "@/components/admin/finance/ui";

type Teachers = NonNullable<Awaited<ReturnType<typeof teacherList>>>;

function PayoutsTab({ teachers }: { teachers: Teachers["rows"] }) {
  const { can } = usePermissions();
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Payout | null>(null);
  const { data, error } = useApi<{ payouts: Payout[] }>(`/api/admin/finance/payouts${status ? `?status=${status}` : ""}`, { keepPreviousData: true });
  const manage = can("payouts.manage");
  return (
    <Panel
      title="Teacher payouts"
      description="Payouts settle the 70% share teachers earn on delivered classes. Gateway fees are never deducted from it."
      action={
        <div className="flex gap-2">
          <SelectInput aria-label="Status" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: "", label: "All statuses" }, ...Object.keys(PAYOUT_NEXT).map((s) => ({ value: s, label: s.replace("_", " ").toLowerCase() }))]} />
          {manage ? <PrimaryButton onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden /> New payout</PrimaryButton> : null}
        </div>
      }
    >
      {error ? <ErrorCard error={error} /> : null}
      {data ? (
        <DataTable
          rows={data.payouts as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.id)}
          onRowClick={manage ? (r) => setSelected(r as unknown as Payout) : undefined}
          columns={[
            { key: "number", label: "Payout" },
            { key: "teacher", label: "Teacher" },
            { key: "periodMonth", label: "Month" },
            { key: "accruedMinor", label: "Accrued", unit: "money" },
            { key: "adjustmentMinor", label: "Adj.", unit: "money" },
            { key: "amountMinor", label: "Amount", unit: "money" },
            { key: "status", label: "Status", render: (r) => <Badge>{r.status as string}</Badge> },
            { key: "scheduledFor", label: "Scheduled", render: (r) => fmtDate(r.scheduledFor as string | null) },
            { key: "paidAt", label: "Paid", render: (r) => fmtDate(r.paidAt as string | null) },
            { key: "reference", label: "Reference", className: "font-mono text-xs text-muted" },
          ]}
          empty="No payouts yet. Raise one when a teacher has unsettled earnings."
        />
      ) : null}
      <CreatePayoutDrawer open={creating} onClose={() => setCreating(false)} teachers={teachers} />
      <PayoutStatusDrawer payout={selected} onClose={() => setSelected(null)} />
    </Panel>
  );
}

export default function FinanceTeachersPage() {
  const { qs } = useRangeQuery();
  const { get, set } = useUrlState();
  const router = useRouter();
  const tab = get("tab", "earnings") as "earnings" | "payouts";
  const { data, error, refresh } = useApi<Teachers>(`/api/admin/finance/teachers?${qs}`, { keepPreviousData: true });
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const t = data.totals;
  const tiles = [
    { key: "rev", label: "Eligible revenue", value: t.eligibleRevenueMinor, formula: "Recognised revenue from classes delivered in the range." },
    { key: "earn", label: "Teacher earnings", value: t.teacherEarningsMinor, formula: "Teachers' share (default 70%) of eligible revenue." },
    { key: "plat", label: "Platform share", value: t.platformShareMinor, formula: "RemedialOne's commission (default 30%)." },
    { key: "paid", label: "Payouts completed", value: t.payoutsPaidMinor, formula: "Payouts marked PAID in the range." },
    { key: "pend", label: "Pending payouts (to date)", value: t.pendingPayoutMinor, formula: "All earnings to date − all PAID payouts." },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {tiles.map((k, i) => (
          <KpiCard key={k.key} index={i} kpi={{ key: k.key, label: k.label, unit: "money", value: k.value, comparison: null, formula: k.formula, source: "TeacherEarning / TeacherPayout" }} />
        ))}
      </div>
      <div>
        <Segmented label="Teacher view" value={tab} onChange={(v) => set({ tab: v === "earnings" ? null : v })} options={[{ value: "earnings", label: "Earnings" }, { value: "payouts", label: "Payouts" }]} />
      </div>
      {tab === "payouts" ? (
        <PayoutsTab teachers={data.rows} />
      ) : (
        <Panel title="Teacher performance & earnings" description={`${t.completed.toLocaleString("en-IN")} classes · ${t.teachingHours.toLocaleString("en-IN")} teaching hours in the range. Click a teacher for the class-by-class calculation.`}>
          <DataTable
            rows={data.rows as unknown as Record<string, unknown>[]}
            rowKey={(r) => String(r.id)}
            onRowClick={(r) => router.push(`/admin/finance/teachers/${r.id}?${qs}`)}
            columns={[
              { key: "name", label: "Teacher", render: (r) => <span className="font-medium">{r.name as string}<span className="ml-1.5 text-xs font-normal text-muted-2">{(r.teacherCode as string) ?? ""}</span></span> },
              { key: "activeStudents", label: "Active students", unit: "count" },
              { key: "completed", label: "Done", unit: "count" },
              { key: "cancelled", label: "Cancelled", unit: "count" },
              { key: "noShows", label: "No-shows", unit: "count" },
              { key: "teachingHours", label: "Hours", unit: "hours" },
              { key: "eligibleRevenueMinor", label: "Revenue", unit: "money" },
              { key: "teacherEarningsMinor", label: "Earned (70%)", unit: "money" },
              { key: "platformShareMinor", label: "Platform", unit: "money" },
              { key: "pendingPayoutMinor", label: "Pending", unit: "money" },
            ]}
            footer={["Total", "", fmtValue(t.completed, "count"), "", "", fmtValue(t.teachingHours, "hours"), fmtValue(t.eligibleRevenueMinor, "money"), fmtValue(t.teacherEarningsMinor, "money"), fmtValue(t.platformShareMinor, "money"), fmtValue(t.pendingPayoutMinor, "money")]}
            empty="No teacher activity in this range."
          />
        </Panel>
      )}
    </div>
  );
}
