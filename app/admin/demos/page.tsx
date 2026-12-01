"use client";

import { Suspense, useEffect, useState } from "react";
import { CalendarCheck, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { useApi, useDebouncedValue } from "@/lib/client/apiCache";
import { useUrlState } from "@/lib/client/useUrlState";
import { usePermissions } from "@/lib/client/usePermissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { Segmented } from "@/components/admin/leads/LeadUi";
import { DemoList, type DemoRow } from "@/components/admin/demos/DemoList";

const PAGE_SIZE = 20;
const VIEWS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Awaiting completion" },
  { key: "completed", label: "Completed" },
  { key: "rescheduled", label: "Rescheduled" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
] as const;

export default function AdminDemosPage() {
  return (
    <Suspense fallback={<SkeletonList rows={5} />}>
      <DemosView />
    </Suspense>
  );
}

function DemosView() {
  const url = useUrlState();
  const view = url.get("view", "upcoming");
  const counselor = url.get("counselor");
  const page = Math.max(1, Number(url.get("page", "1")) || 1);
  const [q, setQ] = useState(url.get("q"));
  const debouncedQ = useDebouncedValue(q, 300);
  useEffect(() => {
    if (debouncedQ !== url.get("q")) url.set({ q: debouncedQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const params = new URLSearchParams({ view, limit: String(PAGE_SIZE), offset: String((page - 1) * PAGE_SIZE) });
  if (url.get("q")) params.set("q", url.get("q"));
  if (counselor) params.set("counselor", counselor);
  const { data, refresh } = useApi<{ demos: DemoRow[]; total: number }>(`/api/admin/demos?${params.toString()}`, {
    keepPreviousData: true,
  });
  const perms = usePermissions();
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Demo bookings"
        description="Every demo class booked for a lead. Book new demos from the lead's page so the teacher is matched to the requirement."
      />
      <Segmented value={view} onChange={(key) => url.set({ view: key === "upcoming" ? null : key })} options={VIEWS.map((v) => ({ ...v }))} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" aria-hidden />
          <Input
            className="pl-10"
            placeholder="Search student, teacher or subject"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search demos"
          />
        </div>
        <select
          aria-label="Counsellor"
          className="h-12 rounded-xl border border-border bg-white px-3 text-sm"
          value={counselor}
          onChange={(e) => url.set({ counselor: e.target.value })}
        >
          <option value="">All counsellors</option>
          <option value="mine">My leads</option>
        </select>
      </div>

      {!data ? (
        <SkeletonList rows={5} />
      ) : data.demos.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No demos here"
          description={view === "upcoming" ? "Book a demo from a lead's page." : "Nothing matches this view."}
        />
      ) : (
        <>
          <DemoList demos={data.demos} canManage={perms.can("demos.manage")} onChanged={() => void refresh()} />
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
    </div>
  );
}
