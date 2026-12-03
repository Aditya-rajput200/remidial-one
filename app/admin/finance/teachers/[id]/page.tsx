"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import type { teacherDetail } from "@/lib/finance/teachers";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { PayoutStatusDrawer, type Payout } from "@/components/admin/finance/PayoutDrawers";
import { Badge, DataTable, ErrorCard, fmtDate, fmtValue, PageSkeleton, Panel, Stat } from "@/components/admin/finance/ui";

type Detail = NonNullable<Awaited<ReturnType<typeof teacherDetail>>>;

export default function TeacherFinancePage() {
  const { id } = useParams<{ id: string }>();
  const { qs, label } = useRangeQuery();
  const { can } = usePermissions();
  const [selected, setSelected] = useState<Payout | null>(null);
  const { data, error, refresh } = useApi<Detail>(`/api/admin/finance/teachers/${id}?${qs}`, { keepPreviousData: true });
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const c = data.calculation;
  const shares = c.shareBpsUsed.map((b) => `${b / 100}%`).join(", ") || "—";
  return (
    <div className="flex flex-col gap-4">
      <Link href={`/admin/finance/teachers?${qs}`} className="inline-flex w-fit items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All teachers
      </Link>
      <Panel
        title={
          <span>
            {data.teacher.name} <span className="ml-1 text-sm font-normal text-muted-2">{data.teacher.teacherCode}</span>
          </span>
        }
        description={`Earnings calculation · ${label}`}
        action={<Badge>{data.teacher.status}</Badge>}
      >
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <Stat label="Eligible revenue" value={fmtValue(c.eligibleRevenueMinor, "money")} sub="Σ class revenue (reversals included)" />
          <Stat label={`Teacher share (${shares})`} value={fmtValue(c.teacherMinor, "money")} />
          <Stat label="Platform share" value={fmtValue(c.platformMinor, "money")} />
          <Stat label="Unsettled to date" value={fmtValue(data.unsettled.teacherMinor, "money")} sub={`${data.unsettled.count} earning(s) not in a payout`} />
        </div>
        <p className="mt-4 rounded-xl bg-surface px-3 py-2 text-xs text-muted">
          Each class snapshots its own share rate when it is delivered, so a later rate change never rewrites past earnings. Gateway charges are a platform expense and are not deducted here.
        </p>
      </Panel>
      <Panel title="Class-by-class earnings" description="Every ledger row behind the totals above.">
        <DataTable
          dense
          rows={data.earnings as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.id)}
          columns={[
            { key: "classDate", label: "Class date", render: (r) => fmtDate((r.classDate as string) ?? (r.earnedAt as string)) },
            { key: "kind", label: "Type", render: (r) => <Badge tone={r.kind === "REVERSAL" ? "bad" : r.kind === "CLASS_EARNING" ? "good" : "neutral"}>{String(r.kind).replace("_", " ")}</Badge> },
            { key: "student", label: "Student" },
            { key: "subject", label: "Subject" },
            { key: "durationMinutes", label: "Minutes", unit: "count" },
            { key: "revenueMinor", label: "Revenue", unit: "money" },
            { key: "teacherShareBps", label: "Share", align: "right", render: (r) => `${(r.teacherShareBps as number) / 100}%` },
            { key: "teacherMinor", label: "Teacher", unit: "money" },
            { key: "platformMinor", label: "Platform", unit: "money" },
            { key: "payoutId", label: "Settled", render: (r) => (r.payoutId ? <Badge tone="good">In payout</Badge> : <Badge tone="warn">Unsettled</Badge>) },
          ]}
          footer={["Total", "", "", "", "", fmtValue(c.eligibleRevenueMinor, "money"), "", fmtValue(c.teacherMinor, "money"), fmtValue(c.platformMinor, "money"), ""]}
          empty="No earnings in this range."
        />
      </Panel>
      <Panel title="Payout history">
        <DataTable
          rows={data.payouts as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.id)}
          onRowClick={can("payouts.manage") ? (r) => setSelected({ ...(r as unknown as Payout), teacher: data.teacher.name }) : undefined}
          columns={[
            { key: "number", label: "Payout" },
            { key: "periodMonth", label: "Month" },
            { key: "amountMinor", label: "Amount", unit: "money" },
            { key: "status", label: "Status", render: (r) => <Badge>{r.status as string}</Badge> },
            { key: "paidAt", label: "Paid on", render: (r) => fmtDate(r.paidAt as string | null) },
            { key: "reference", label: "Reference", className: "font-mono text-xs text-muted" },
          ]}
          empty="No payouts yet."
        />
      </Panel>
      <PayoutStatusDrawer payout={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
