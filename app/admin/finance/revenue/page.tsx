"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { Search } from "lucide-react";
import { useApi, useDebouncedValue } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { compare } from "@/lib/finance/growth";
import type { buildRevenue, listPayments } from "@/lib/finance/revenue";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { Badge, BarList, DataTable, Delta, ErrorCard, fmtDate, fmtValue, GhostButton, Legend, PageSkeleton, Panel, SectionTitle, SelectInput, Stat, TextInput } from "@/components/admin/finance/ui";
import { FIN_VIZ, TrendChart } from "@/components/admin/finance/charts";

type Revenue = Awaited<ReturnType<typeof buildRevenue>>;
type Payments = Awaited<ReturnType<typeof listPayments>>;

/** Gross fee → net collections as a waterfall of horizontal steps. */
function Waterfall({ b }: { b: Revenue["breakdown"] }) {
  const steps = [
    { label: "Gross fees (list price)", value: b.grossFeesMinor, kind: "total" as const },
    { label: "Discounts", value: -b.discountsMinor, kind: "minus" as const },
    { label: "Tax charged", value: b.taxMinor, kind: "plus" as const },
    { label: "Refunds", value: -b.refundsMinor, kind: "minus" as const },
    { label: "Net collections", value: b.netCollectionsMinor, kind: "result" as const },
  ];
  const max = Math.max(1, b.grossFeesMinor + b.taxMinor, b.netCollectionsMinor);
  return (
    <ul className="flex flex-col gap-2">
      {steps.map((s, i) => (
        <li key={s.label} className="grid grid-cols-[minmax(120px,170px)_1fr_minmax(90px,auto)] items-center gap-3 text-sm">
          <span className="truncate text-muted">{s.label}</span>
          <div className="h-6 w-full overflow-hidden rounded-md bg-surface">
            <div
              className="fin-bar h-6 rounded-md"
              style={{
                width: `${Math.max(1, (Math.abs(s.value) / max) * 100)}%`,
                backgroundColor: s.kind === "minus" ? "#e9b3a9" : s.kind === "result" ? FIN_VIZ.limeDeep : s.kind === "plus" ? "#cfd2c6" : FIN_VIZ.lime,
                "--i": i,
              } as CSSProperties}
            />
          </div>
          <span className={`text-right font-semibold tabular-nums ${s.kind === "minus" && s.value ? "text-error" : "text-ink"}`}>
            {s.kind === "minus" && s.value ? "−" : ""}
            {fmtValue(Math.abs(s.value), "money")}
          </span>
        </li>
      ))}
    </ul>
  );
}

function PaymentsTable({ qs }: { qs: string }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [purpose, setPurpose] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebouncedValue(q, 300);
  const p = new URLSearchParams(qs);
  p.set("page", String(page));
  if (dq) p.set("q", dq);
  if (status) p.set("status", status);
  if (purpose) p.set("purpose", purpose);
  const { data, error } = useApi<Payments>(`/api/admin/finance/payments?${p}`, { keepPreviousData: true });
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <Panel
      title="Payments"
      description="Every payment created in the range, any status. Collected is non-zero only once the payment is captured."
      action={
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" aria-hidden />
            <TextInput value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Student, parent or Razorpay ID" className="w-60 pl-9" aria-label="Search payments" />
          </div>
          <SelectInput aria-label="Status" className="w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} options={[{ value: "", label: "Any status" }, ...["PAID", "PENDING", "AUTHORIZED", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED", "CREATED", "CANCELLED", "EXPIRED"].map((s) => ({ value: s, label: s.replaceAll("_", " ").toLowerCase() }))]} />
          <SelectInput aria-label="Purpose" className="w-auto" value={purpose} onChange={(e) => { setPurpose(e.target.value); setPage(1); }} options={[{ value: "", label: "Packages & demos" }, { value: "package", label: "Packages" }, { value: "demo", label: "Demo fees" }]} />
        </div>
      }
    >
      {error ? <ErrorCard error={error} /> : null}
      {data ? (
        <>
          <DataTable
            rows={data.rows as unknown as Record<string, unknown>[]}
            rowKey={(r) => String(r.id)}
            dense
            columns={[
              { key: "date", label: "Date", render: (r) => fmtDate(r.date as string) },
              { key: "student", label: "Student", render: (r) => (r.studentId ? <Link className="hover:underline" href={`/admin/students/${r.studentId}`}>{r.student as string}</Link> : (r.student as string)) },
              { key: "parent", label: "Payer" },
              { key: "item", label: "Package", className: "max-w-[220px] truncate" },
              { key: "originalFeeMinor", label: "Fee", unit: "money" },
              { key: "discountMinor", label: "Discount", unit: "money" },
              { key: "finalMinor", label: "Final", unit: "money" },
              { key: "collectedMinor", label: "Collected", unit: "money" },
              { key: "refundedMinor", label: "Refunded", unit: "money" },
              { key: "status", label: "Status", render: (r) => <Badge>{r.status as string}</Badge> },
              { key: "gatewayRef", label: "Gateway ref", className: "font-mono text-xs text-muted" },
            ]}
            empty="No payments in this range."
          />
          <div className="mt-4 flex items-center justify-between text-sm text-muted">
            <span>{data.total.toLocaleString("en-IN")} payments</span>
            <div className="flex items-center gap-2">
              <GhostButton className="h-8 px-3 text-xs" disabled={page <= 1} onClick={() => setPage((v) => v - 1)}>Previous</GhostButton>
              <span className="tabular-nums">{page} / {pages}</span>
              <GhostButton className="h-8 px-3 text-xs" disabled={page >= pages} onClick={() => setPage((v) => v + 1)}>Next</GhostButton>
            </div>
          </div>
        </>
      ) : null}
    </Panel>
  );
}

export default function FinanceRevenuePage() {
  const { qs } = useRangeQuery();
  const { can } = usePermissions();
  const { data, error, refresh } = useApi<Revenue>(`/api/admin/finance/revenue?${qs}`, { keepPreviousData: true });
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const b = data.breakdown;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-5">
        <Panel title="From fees to cash" description="Package sales and payments in the range (cash basis)." className="lg:col-span-3" index={0}>
          <Waterfall b={b} />
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-3">
            <Stat label="Net collections" value={fmtValue(b.netCollectionsMinor, "money")} sub={<Delta c={compare(b.netCollectionsMinor, b.previous.netCollectionsMinor, "up-good")} unit="money" compact />} />
            <Stat label="Gateway charges" value={fmtValue(b.gatewayMinor, "money")} sub="Platform expense — never taken from the teacher share" />
            <Stat label="Demo fees collected" value={fmtValue(b.demoFeesMinor, "money")} />
          </div>
          {data.taxNote ? <p className="mt-4 rounded-xl bg-surface px-3 py-2 text-xs text-muted">{data.taxNote}</p> : null}
        </Panel>
        <Panel title="Earned vs prepaid" description="Collections become revenue only when classes are delivered." className="lg:col-span-2" index={1}>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Recognised revenue" value={fmtValue(b.recognisedMinor, "money")} sub={<Delta c={compare(b.recognisedMinor, b.previous.recognisedMinor, "up-good")} unit="money" compact />} />
            <Stat label="Unearned balance (end of range)" value={fmtValue(b.deferredMinor, "money")} sub="Liability for classes still owed" />
            <Stat label="Teacher share" value={fmtValue(b.teacherMinor, "money")} />
            <Stat label="Platform commission" value={fmtValue(b.platformMinor, "money")} sub={<Delta c={compare(b.platformMinor, b.previous.platformMinor, "up-good")} unit="money" compact />} />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-border pt-4 text-sm">
            <Stat label="Outstanding now" value={fmtValue(b.outstanding.amountMinor, "money")} sub={`${b.outstanding.count} package(s)`} />
            <Stat label="Failed in range" value={fmtValue(b.failed.amountMinor, "money")} sub={`${b.failed.count} attempt(s)`} tone={b.failed.count ? "bad" : undefined} />
            <Stat label="Awaiting gateway" value={fmtValue(b.pendingVerification.amountMinor, "money")} sub={`${b.pendingVerification.count} payment(s)`} />
          </div>
        </Panel>
      </div>
      <Panel title="Daily collections & recognised revenue" action={<Legend items={[{ label: "Collected", color: FIN_VIZ.lime }, { label: "Recognised", color: FIN_VIZ.teacher }]} />} index={2}>
        <TrendChart
          height={240}
          data={data.daily.map((d) => ({ label: new Date(`${d.day}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }), collected: d.collectedMinor - d.refundedMinor, recognised: d.recognisedMinor }))}
          series={[{ key: "collected", label: "Net collected", color: FIN_VIZ.lime }, { key: "recognised", label: "Recognised", color: FIN_VIZ.teacher, kind: "line" }]}
        />
      </Panel>
      <SectionTitle>Recognised revenue breakdown</SectionTitle>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Collections by product" index={0}><BarList unit="money" rows={data.collectionsByProduct} /></Panel>
        <Panel title="Recognised by product" index={1}><BarList unit="money" rows={data.byProduct.map((r) => ({ label: r.label, value: r.recognisedMinor, hint: `${r.classes} classes` }))} /></Panel>
        <Panel title="Recognised by class / grade" index={2}><BarList unit="money" rows={data.byGrade.map((r) => ({ label: r.label, value: r.recognisedMinor }))} /></Panel>
        <Panel title="Recognised by subject" index={3}><BarList unit="money" rows={data.bySubject.map((r) => ({ label: r.label, value: r.recognisedMinor }))} /></Panel>
      </div>
      <Panel title="By teacher (top 20)" description="Recognised revenue, the teacher's share and the platform's commission." index={4}>
        <DataTable
          rows={data.byTeacher as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.label)}
          initialSort={{ key: "recognisedMinor", dir: "desc" }}
          columns={[
            { key: "label", label: "Teacher" },
            { key: "classes", label: "Classes", unit: "count" },
            { key: "recognisedMinor", label: "Recognised", unit: "money" },
            { key: "teacherMinor", label: "Teacher share", unit: "money" },
            { key: "platformMinor", label: "Platform", unit: "money" },
          ]}
        />
      </Panel>
      {can("payments.read") ? <PaymentsTable qs={qs} /> : null}
    </div>
  );
}
