"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { UsersRound, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { useApi, useDebouncedValue } from "@/lib/client/apiCache";
import { useUrlState } from "@/lib/client/useUrlState";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { classLabel } from "@/lib/matching/classes";

type ParentRow = {
  id: string;
  phone: string | null;
  city: string | null;
  country: string | null;
  communicationPreference: string | null;
  user: { name: string; email: string; status: string };
  children: { status: string; student: { id: string; grade: string | null; user: { name: string } } }[];
};
const PAGE_SIZE = 25;

export default function AdminParentsPage() {
  return (
    <Suspense fallback={<SkeletonTable rows={6} cols={4} />}>
      <ParentsView />
    </Suspense>
  );
}

function ParentsView() {
  const url = useUrlState();
  const page = Math.max(1, Number(url.get("page", "1")) || 1);
  const [q, setQ] = useState(url.get("q"));
  const debouncedQ = useDebouncedValue(q, 300);
  useEffect(() => {
    if (debouncedQ !== url.get("q")) url.set({ q: debouncedQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);
  const p = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String((page - 1) * PAGE_SIZE) });
  if (url.get("q")) p.set("q", url.get("q"));
  const { data } = useApi<{ parents: ParentRow[]; total: number }>(`/api/admin/parents?${p.toString()}`, { keepPreviousData: true });
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Parents"
        description="Parent accounts and the children linked to them. Parents are linked by a counsellor during a student's onboarding — never self-linked."
      />
      <Input placeholder="Search parent or child name, email, phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search parents" />
      {!data ? (
        <SkeletonTable rows={6} cols={4} />
      ) : data.parents.length === 0 ? (
        <EmptyState icon={q ? Search : UsersRound} title="No parents found" description={q ? "Try a different search." : "Parents appear here once linked to a student."} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-white">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                  <th className="px-3 py-3 font-medium">Parent</th>
                  <th className="px-3 py-3 font-medium">Contact</th>
                  <th className="px-3 py-3 font-medium">Children</th>
                  <th className="px-3 py-3 font-medium">Location</th>
                  <th className="px-3 py-3 font-medium">Account</th>
                </tr>
              </thead>
              <tbody>
                {data.parents.map((pr) => (
                  <tr key={pr.id} className="border-b border-border align-top last:border-0">
                    <td className="px-3 py-3">
                      <Link href={`/admin/parents/${pr.id}`} className="font-medium text-ink hover:underline">{pr.user.name}</Link>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">
                      {pr.user.email}
                      {pr.phone ? <div>{pr.phone}</div> : null}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {pr.children.length === 0 ? (
                        <span className="text-muted-2">None</span>
                      ) : (
                        pr.children.map((c) => (
                          <div key={c.student.id}>
                            <Link href={`/admin/students/${c.student.id}`} className="text-ink hover:underline">{c.student.user.name}</Link>
                            <span className="text-muted"> · {classLabel(c.student.grade)}{c.status !== "APPROVED" ? ` · ${c.status.toLowerCase()}` : ""}</span>
                          </div>
                        ))
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">{[pr.city, pr.country].filter(Boolean).join(", ") || "—"}</td>
                    <td className="px-3 py-3 text-xs text-muted">{pr.user.status === "ACTIVE" ? "Active" : "Password not set yet"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-sm text-muted">
            <span>{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, data.total)} of {data.total}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary-outline" disabled={page <= 1} onClick={() => url.set({ page: page - 1 }, { resetPage: false })} aria-label="Previous page"><ChevronLeft className="h-4 w-4" aria-hidden /></Button>
              <Button size="sm" variant="secondary-outline" disabled={page >= totalPages} onClick={() => url.set({ page: page + 1 }, { resetPage: false })} aria-label="Next page"><ChevronRight className="h-4 w-4" aria-hidden /></Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
