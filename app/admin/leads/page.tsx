"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Inbox, Plus, Search, ChevronLeft, ChevronRight, BookOpenCheck, Trash2, Loader2 } from "lucide-react";
import { invalidateApi, useApi, useDebouncedValue } from "@/lib/client/apiCache";
import { confirmToast, toast, toastError } from "@/lib/toast";
import { useUrlState } from "@/lib/client/useUrlState";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import {
  DemoStatusLabel,
  PriorityLabel,
  Segmented,
  StageBadge,
  formatDate,
} from "@/components/admin/leads/LeadUi";
import { LEAD_STAGES, LEAD_STAGE_LABEL, LEAD_TYPE_LABEL, formatLeadNumber } from "@/lib/leads/stages";

type LeadRow = {
  id: string;
  leadNumber: number;
  parentName: string;
  studentName: string;
  relation: string;
  email: string | null;
  phone: string;
  leadType: keyof typeof LEAD_TYPE_LABEL;
  focusArea: string | null;
  message: string | null;
  classBand: string | null;
  subjects: string[];
  city: string | null;
  country: string | null;
  source: string | null;
  stage: string;
  priority: string;
  ebookDownloadedAt: string | null;
  nextFollowUpAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  assignedCounselor: { id: string; name: string } | null;
  demos: { status: string; scheduledAt: string }[];
};

type ListResponse = {
  leads: LeadRow[];
  total: number;
  counts: { active: number; converted: number; lost: number; archived: number };
};

type Options = { counselors: { id: string; name: string }[] };

const PAGE_SIZE = 25;

const selectClass =
  "h-10 rounded-full border border-border bg-white px-3 pr-8 text-sm text-ink focus:border-ink/40 focus:outline-none";

export default function AdminLeadsPage() {
  return (
    <Suspense fallback={<SkeletonTable rows={8} cols={6} />}>
      <LeadsView />
    </Suspense>
  );
}

function LeadsView() {
  const router = useRouter();
  const url = useUrlState();
  const view = url.get("view", "active");
  const page = Math.max(1, Number(url.get("page", "1")) || 1);

  // Search is typed locally and debounced into the URL.
  const [q, setQ] = useState(url.get("q"));
  const debouncedQ = useDebouncedValue(q, 300);
  useEffect(() => {
    if (debouncedQ !== url.get("q")) url.set({ q: debouncedQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const params = new URLSearchParams();
  for (const key of ["view", "q", "stage", "leadType", "priority", "counselor", "demo", "ebook", "followUp", "sort", "source"]) {
    const v = url.get(key);
    if (v) params.set(key, v);
  }
  if (!params.has("view")) params.set("view", "active");
  params.set("limit", String(PAGE_SIZE));
  params.set("offset", String((page - 1) * PAGE_SIZE));

  const { data, error } = useApi<ListResponse>(`/api/admin/leads?${params.toString()}`, { keepPreviousData: true });
  const { data: options } = useApi<Options>("/api/admin/leads/options");
  const leads = data?.leads ?? null;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const filtered = ["stage", "leadType", "priority", "counselor", "demo", "ebook", "followUp", "source"].some((k) => url.get(k));

  // --- Delete (single row + bulk) ------------------------------------------
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  // Only leads on the current page count as selected — paging/filtering
  // never leaves hidden rows queued for deletion.
  const visibleSelected = (leads ?? []).filter((l) => selected.has(l.id)).map((l) => l.id);
  const allOnPageSelected = Boolean(leads?.length) && visibleSelected.length === leads!.length;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function runDelete(ids: string[], label: string) {
    const ok = await confirmToast(`Delete ${label}?`, {
      description: "This permanently removes the lead with its notes, history and demo bookings. Leads with a paid demo are kept.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/leads/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not delete.");
      const skipped = (body.skippedPaid ?? []).length as number;
      if (body.deleted) toast.success(`${body.deleted} lead${body.deleted === 1 ? "" : "s"} deleted`);
      if (skipped) {
        toast.warning(`${skipped} lead${skipped === 1 ? " was" : "s were"} kept`, {
          description: "They have a paid demo booking, so the payment stays on record.",
        });
      }
      setSelected(new Set());
      invalidateApi("/api/admin/leads");
    } catch (error) {
      toastError(error, "Could not delete.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Leads"
        description="Every inquiry from the website, forms and counsellors — from first contact to enrolled student."
        action={
          <Button href="/admin/leads/new" variant="primary-lime" size="sm">
            <Plus className="h-4 w-4" aria-hidden />
            New lead
          </Button>
        }
      />

      <Segmented
        value={view}
        onChange={(key) => url.set({ view: key === "active" ? null : key })}
        options={[
          { key: "active", label: "Active", count: data?.counts.active },
          { key: "converted", label: "Converted", count: data?.counts.converted },
          { key: "lost", label: "Lost", count: data?.counts.lost },
          { key: "archived", label: "Transferred / archived", count: data?.counts.archived },
          { key: "all", label: "All" },
        ]}
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-3 sm:p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" aria-hidden />
          <Input
            placeholder="Search name, phone, email, city or lead ID (L-00042)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-10"
            aria-label="Search leads"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <FilterSelect label="Stage" value={url.get("stage")} onChange={(v) => url.set({ stage: v })}>
            {LEAD_STAGES.map((s) => (
              <option key={s} value={s}>
                {LEAD_STAGE_LABEL[s]}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Type" value={url.get("leadType")} onChange={(v) => url.set({ leadType: v })}>
            {Object.entries(LEAD_TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Counsellor" value={url.get("counselor")} onChange={(v) => url.set({ counselor: v })}>
            <option value="mine">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
            {options?.counselors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Priority" value={url.get("priority")} onChange={(v) => url.set({ priority: v })}>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </FilterSelect>
          <FilterSelect label="Demo" value={url.get("demo")} onChange={(v) => url.set({ demo: v })}>
            <option value="none">Not booked</option>
            <option value="booked">Booked (upcoming)</option>
            <option value="completed">Completed</option>
          </FilterSelect>
          <FilterSelect label="E-book" value={url.get("ebook")} onChange={(v) => url.set({ ebook: v })}>
            <option value="yes">Downloaded</option>
            <option value="no">Not downloaded</option>
          </FilterSelect>
          <FilterSelect label="Follow-up" value={url.get("followUp")} onChange={(v) => url.set({ followUp: v })}>
            <option value="overdue">Overdue</option>
            <option value="today">Due today</option>
          </FilterSelect>
          <FilterSelect label="Sort" value={url.get("sort")} onChange={(v) => url.set({ sort: v })} emptyLabel="Newest first">
            <option value="oldest">Oldest first</option>
            <option value="followUp">Next follow-up</option>
            <option value="priority">Priority</option>
            <option value="number">Lead ID</option>
          </FilterSelect>
          {filtered ? (
            <button
              type="button"
              className="h-10 px-2 text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
              onClick={() =>
                url.set({ stage: null, leadType: null, priority: null, counselor: null, demo: null, ebook: null, followUp: null, source: null })
              }
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {error && !data ? (
        <p className="rounded-xl border border-error/30 bg-error-soft p-4 text-sm text-error">{error}</p>
      ) : leads === null ? (
        <SkeletonTable rows={8} cols={6} />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={q || filtered ? Search : Inbox}
          title="No leads here"
          description={q || filtered ? "Try a different search or clear the filters." : "New website inquiries will appear here automatically."}
        />
      ) : (
        <>
          {/* Mobile: cards */}
          <ul className="flex flex-col gap-3 md:hidden">
            {leads.map((lead) => (
              <li key={lead.id}>
                <Link
                  href={`/admin/leads/${lead.id}`}
                  className="block rounded-2xl border border-border bg-white p-4 active:bg-surface"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs text-muted-2">{formatLeadNumber(lead.leadNumber)}</div>
                      <div className="truncate font-semibold text-ink">{lead.studentName || lead.parentName}</div>
                      <div className="text-sm text-muted">{lead.phone}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <StageBadge stage={lead.stage} />
                      <button
                        type="button"
                        aria-label="Delete lead"
                        disabled={deleting}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void runDelete([lead.id], `lead ${formatLeadNumber(lead.leadNumber)}`);
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-error-soft hover:text-error"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    {lead.classBand ? <span>{lead.classBand}</span> : null}
                    {lead.subjects.length ? <span>{lead.subjects.join(", ")}</span> : null}
                    <span>Demo: <DemoStatusLabel status={lead.demos[0]?.status} /></span>
                    <PriorityLabel priority={lead.priority} />
                    <span>{lead.assignedCounselor?.name ?? "Unassigned"}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {visibleSelected.length ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-error/30 bg-error-soft px-4 py-2.5 text-sm">
              <span className="font-medium text-ink">{visibleSelected.length} selected</span>
              <Button
                size="sm"
                className="gap-1.5 bg-error text-white hover:bg-error/90"
                disabled={deleting}
                onClick={() => runDelete(visibleSelected, `${visibleSelected.length} lead${visibleSelected.length === 1 ? "" : "s"}`)}
              >
                {deleting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
                Delete selected
              </Button>
              <button type="button" className="text-sm font-medium text-muted hover:text-ink" onClick={() => setSelected(new Set())}>
                Clear selection
              </button>
            </div>
          ) : null}

          {/* Tablet / desktop: table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-border bg-white md:block">
            <table className="w-full min-w-[1280px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all leads on this page"
                      className="h-4 w-4 accent-[var(--color-error)]"
                      checked={allOnPageSelected}
                      onChange={() =>
                        setSelected(allOnPageSelected ? new Set() : new Set((leads ?? []).map((l) => l.id)))
                      }
                    />
                  </th>
                  <th className="px-3 py-3 font-medium">Lead</th>
                  <th className="px-3 py-3 font-medium">Contact</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Query</th>
                  <th className="px-3 py-3 font-medium">Class &amp; subjects</th>
                  <th className="px-3 py-3 font-medium">Location</th>
                  <th className="px-3 py-3 font-medium">Source</th>
                  <th className="px-3 py-3 font-medium">Counsellor</th>
                  <th className="px-3 py-3 font-medium">E-book</th>
                  <th className="px-3 py-3 font-medium">Demo</th>
                  <th className="px-3 py-3 font-medium">Stage</th>
                  <th className="px-3 py-3 font-medium">Priority</th>
                  <th className="px-3 py-3 font-medium">Created</th>
                  <th className="w-12 px-3 py-3" />
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => {
                  const overdue = lead.nextFollowUpAt && new Date(lead.nextFollowUpAt) < new Date();
                  return (
                    <tr
                      key={lead.id}
                      className="cursor-pointer border-b border-border align-top last:border-0 hover:bg-surface"
                      onClick={() => router.push(`/admin/leads/${lead.id}`)}
                    >
                      <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${lead.studentName || lead.parentName || "lead"}`}
                          className="h-4 w-4 accent-[var(--color-error)]"
                          checked={selected.has(lead.id)}
                          onChange={() => toggle(lead.id)}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          href={`/admin/leads/${lead.id}`}
                          className="font-medium text-ink hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {lead.studentName || lead.parentName || "—"}
                        </Link>
                        <div className="text-xs text-muted-2">{formatLeadNumber(lead.leadNumber)}</div>
                        {lead.parentName && lead.studentName ? (
                          <div className="text-xs text-muted">Parent: {lead.parentName}</div>
                        ) : null}
                      </td>
                      <td className="px-3 py-3">
                        <div className="whitespace-nowrap text-ink">{lead.phone}</div>
                        <div className="max-w-[180px] truncate text-xs text-muted">{lead.email ?? "—"}</div>
                      </td>
                      <td className="px-3 py-3 text-muted">{LEAD_TYPE_LABEL[lead.leadType] ?? lead.leadType}</td>
                      <td className="px-3 py-3">
                        <div className="line-clamp-2 max-w-[200px] text-xs text-muted">{lead.focusArea || lead.message || "—"}</div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <div className="text-ink">{lead.classBand ?? "—"}</div>
                        <div className="max-w-[160px] text-muted">{lead.subjects.join(", ") || ""}</div>
                      </td>
                      <td className="px-3 py-3 text-xs text-muted">
                        {[lead.city, lead.country].filter(Boolean).join(", ") || "—"}
                      </td>
                      <td className="px-3 py-3 text-xs text-muted">{lead.source ?? "—"}</td>
                      <td className="px-3 py-3 text-xs">
                        {lead.assignedCounselor ? (
                          <span className="text-ink">{lead.assignedCounselor.name}</span>
                        ) : (
                          <span className="text-amber-700">Unassigned</span>
                        )}
                        {lead.nextFollowUpAt ? (
                          <div className={overdue ? "text-error" : "text-muted"}>
                            Follow up {formatDate(lead.nextFollowUpAt)}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {lead.ebookDownloadedAt ? (
                          <span className="inline-flex items-center gap-1 text-lime-deep">
                            <BookOpenCheck className="h-3.5 w-3.5" aria-hidden /> Yes
                          </span>
                        ) : (
                          <span className="text-muted-2">No</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <DemoStatusLabel status={lead.demos[0]?.status} />
                      </td>
                      <td className="px-3 py-3">
                        <StageBadge stage={lead.stage} />
                      </td>
                      <td className="px-3 py-3">
                        <PriorityLabel priority={lead.priority} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs text-muted">{formatDate(lead.createdAt)}</td>
                      <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={`Delete ${lead.studentName || lead.parentName || "lead"}`}
                          title="Delete lead"
                          disabled={deleting}
                          onClick={() => runDelete([lead.id], `lead ${formatLeadNumber(lead.leadNumber)}`)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-error-soft hover:text-error disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-3 text-sm text-muted">
            <span>
              {data!.total === 0
                ? "0 leads"
                : `${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, data!.total)} of ${data!.total}`}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary-outline"
                disabled={page <= 1}
                onClick={() => url.set({ page: page - 1 }, { resetPage: false })}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </Button>
              <Button
                size="sm"
                variant="secondary-outline"
                disabled={page >= totalPages}
                onClick={() => url.set({ page: page + 1 }, { resetPage: false })}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
  emptyLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  emptyLabel?: string;
}) {
  return (
    <select
      aria-label={label}
      className={selectClass}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{emptyLabel ?? `${label}: all`}</option>
      {children}
    </select>
  );
}
