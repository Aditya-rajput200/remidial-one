"use client";

import { Suspense, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, CreditCard, Search } from "lucide-react";
import { useApi, useDebouncedValue } from "@/lib/client/apiCache";
import { useUrlState } from "@/lib/client/useUrlState";
import { usePermissions } from "@/lib/client/usePermissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { Segmented, formatDate, formatMoney } from "@/components/admin/leads/LeadUi";
import { DemoBookingDrawer, BookingStatusPill, type DemoBookingRow } from "@/components/admin/demo-bookings/DemoBookingDrawer";
import { cn } from "@/lib/cn";

const PAGE_SIZE = 20;
const STATUSES = [
  { key: "all", label: "All" },
  { key: "AWAITING_COUNSELLOR", label: "Awaiting counsellor" },
  { key: "PAYMENT_PENDING", label: "Payment pending" },
  { key: "SCHEDULED", label: "Scheduled" },
  { key: "COMPLETED", label: "Completed" },
  { key: "NO_SHOW", label: "No show" },
  { key: "CANCELLED", label: "Cancelled" },
] as const;

type ListResponse = {
  bookings: DemoBookingRow[];
  total: number;
  counts: Record<string, number>;
  counselors?: { id: string; name: string }[];
};

export default function AdminDemoBookingsPage() {
  return (
    <Suspense fallback={<SkeletonList rows={6} />}>
      <BookingsView />
    </Suspense>
  );
}

function BookingsView() {
  const url = useUrlState();
  const status = url.get("status", "all");
  const payment = url.get("payment");
  const counselor = url.get("counselor");
  const open = url.get("open");
  const page = Math.max(1, Number(url.get("page", "1")) || 1);
  const [q, setQ] = useState(url.get("q"));
  const debouncedQ = useDebouncedValue(q, 300);
  useEffect(() => {
    if (debouncedQ !== url.get("q")) url.set({ q: debouncedQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String((page - 1) * PAGE_SIZE), withOptions: "1" });
  if (status !== "all") params.set("status", status);
  if (payment) params.set("payment", payment);
  if (counselor) params.set("counselor", counselor);
  if (url.get("q")) params.set("q", url.get("q"));
  const { data, refresh } = useApi<ListResponse>(`/api/admin/demo-bookings?${params.toString()}`, { keepPreviousData: true });
  const perms = usePermissions();
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const allCount = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : undefined;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Paid demo bookings"
        description="Demos families booked (and paid for) through enrollment, or that staff booked for them. Paid bookings wait here until a counsellor calls and schedules the demo."
      />
      <Segmented
        value={status}
        onChange={(key) => url.set({ status: key === "all" ? null : key })}
        options={STATUSES.map((s) => ({ key: s.key, label: s.label, count: s.key === "all" ? allCount : (data?.counts[s.key] ?? (data ? 0 : undefined)) }))}
      />
      <div className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" aria-hidden />
          <Input className="pl-10" placeholder="Search student, parent, phone, DB-/L- number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search demo bookings" />
        </div>
        <select aria-label="Payment" className="h-12 rounded-xl border border-border bg-white px-3 text-sm" value={payment} onChange={(e) => url.set({ payment: e.target.value })}>
          <option value="">Any payment</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Unpaid</option>
          <option value="free">No charge (included)</option>
          <option value="refunded">Refunded</option>
        </select>
        <select aria-label="Counsellor" className="h-12 rounded-xl border border-border bg-white px-3 text-sm" value={counselor} onChange={(e) => url.set({ counselor: e.target.value })}>
          <option value="">All counsellors</option>
          <option value="me">Assigned to me</option>
          <option value="unassigned">Unassigned</option>
          {data?.counselors?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {!data ? (
        <SkeletonList rows={6} />
      ) : data.bookings.length === 0 ? (
        <EmptyState icon={CreditCard} title="No demo bookings here" description="Bookings appear when a family books a demo at /enroll or staff book one from a lead." />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-border bg-white">
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-surface text-left text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Booking</th>
                  <th scope="col" className="px-4 py-3 font-medium">Student / parent</th>
                  <th scope="col" className="px-4 py-3 font-medium">Plan</th>
                  <th scope="col" className="px-4 py-3 font-medium">Fee</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium">Counsellor</th>
                </tr>
              </thead>
              <tbody>
                {data.bookings.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => url.set({ open: b.id }, { resetPage: false })}
                    className={cn("cursor-pointer border-t border-border hover:bg-surface/60", open === b.id && "bg-lime-soft/40")}
                  >
                    <td className="px-4 py-3">
                      <button type="button" className="font-semibold text-ink underline-offset-2 hover:underline" onClick={() => url.set({ open: b.id }, { resetPage: false })}>
                        {b.number}
                      </button>
                      <span className="block text-xs text-muted">{formatDate(b.createdAt, true)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-ink">{b.lead.studentName}</span>
                      <span className="block text-xs text-muted">
                        {b.lead.parentName || "—"} · {b.lead.phone}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {(b.lead.selectedPlan as { name?: string } | null)?.name ?? "—"}
                      <span className="block">{b.lead.classBand ?? ""}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-ink">{b.feeMinor > 0 ? formatMoney(b.feeMinor, b.currency) : "Included"}</span>
                      <span className="block text-xs text-muted">{b.refundedAt ? "Refunded" : b.paidAt ? "Paid" : b.feeMinor > 0 ? (b.payments[0]?.status === "FAILED" ? "Failed" : "Unpaid") : "No charge"}</span>
                    </td>
                    <td className="px-4 py-3">
                      <BookingStatusPill status={b.status} rescheduled={b.rescheduled} />
                      {b.demoClass && b.status === "SCHEDULED" ? <span className="mt-1 block text-xs text-muted">{formatDate(b.demoClass.scheduledAt, true)}</span> : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">{b.assignedCounselor?.name ?? "Unassigned"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-border md:hidden">
              {data.bookings.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => url.set({ open: b.id }, { resetPage: false })} className="flex w-full flex-col gap-1 p-4 text-left">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{b.lead.studentName}</span>
                      <BookingStatusPill status={b.status} rescheduled={b.rescheduled} />
                    </span>
                    <span className="text-xs text-muted">
                      {b.number} · {b.feeMinor > 0 ? formatMoney(b.feeMinor, b.currency) : "Included"} · {b.paidAt ? "Paid" : b.feeMinor > 0 ? "Unpaid" : "No charge"}
                    </span>
                    <span className="text-xs text-muted">
                      {b.lead.parentName} · {b.lead.phone} · {b.assignedCounselor?.name ?? "Unassigned"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex items-center justify-between text-sm text-muted">
            <span>
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, data.total)} of {data.total}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary-outline" disabled={page <= 1} onClick={() => url.set({ page: page - 1 }, { resetPage: false })} aria-label="Previous page">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </Button>
              <Button size="sm" variant="secondary-outline" disabled={page >= totalPages} onClick={() => url.set({ page: page + 1 }, { resetPage: false })} aria-label="Next page">
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </div>
        </>
      )}

      {open ? (
        <DemoBookingDrawer
          id={open}
          canManage={perms.can("demos.manage")}
          counselors={data?.counselors ?? []}
          onClose={() => url.set({ open: null }, { resetPage: false })}
          onChanged={() => void refresh()}
        />
      ) : null}
    </div>
  );
}
