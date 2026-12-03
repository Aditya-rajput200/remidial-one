"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GraduationCap, Search, Trash2, Star, BarChart3, ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { useApi, useDebouncedValue, invalidateApi } from "@/lib/client/apiCache";
import { useUrlState } from "@/lib/client/useUrlState";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { confirmToast, toast } from "@/lib/toast";

type TeacherRow = {
  id: string;
  status: string;
  phone: string | null;
  highestQualification: string | null;
  degree: string | null;
  yearsExperience: number | null;
  maxStudents: number | null;
  /** Teacher Master ID (M001) and the original Teacher Lead ID (T001). */
  teacherCode: string | null;
  onboardedAt: string | null;
  lead: { leadCode: string } | null;
  user: { name: string; email: string; status: string };
  subjects: { id: string; name: string }[];
  grades: { id: string; name: string }[];
  _count: { availability: number; requirements: number };
  stats: {
    upcoming: number;
    completed: number;
    cancelled: number;
    missed: number;
    averageRating: number | null;
    reviewCount: number;
    activeStudents: number;
  };
};

type Options = { subjects: { id: string; name: string }[]; grades: { id: string; name: string }[] };

const STATUS_TONE: Record<string, "lime" | "ink" | "outline"> = {
  ACTIVE: "lime",
  SUSPENDED: "ink",
  REJECTED: "outline",
};

const PAGE_SIZE = 25;
const sel = "h-10 rounded-full border border-border bg-white px-3 pr-8 text-sm text-ink";

export default function AdminTeachersPage() {
  return (
    <Suspense fallback={<SkeletonTable rows={6} cols={6} />}>
      <TeachersView />
    </Suspense>
  );
}

function TeachersView() {
  const router = useRouter();
  const url = useUrlState();
  const page = Math.max(1, Number(url.get("page", "1")) || 1);
  const [q, setQ] = useState(url.get("q"));
  const debouncedQ = useDebouncedValue(q, 300);
  useEffect(() => {
    if (debouncedQ !== url.get("q")) url.set({ q: debouncedQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String((page - 1) * PAGE_SIZE) });
  for (const k of ["q", "status", "subjectId", "gradeId", "availability", "sort"]) if (url.get(k)) params.set(k, url.get(k));
  const key = `/api/admin/mentors?${params.toString()}`;
  const { data, mutate } = useApi<{ mentors: TeacherRow[]; total: number }>(key, { keepPreviousData: true });
  const { data: options } = useApi<Options>("/api/admin/leads/options");
  const teachers = data?.mentors ?? null;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function deleteTeacher(t: TeacherRow) {
    const ok = await confirmToast(`Delete ${t.user.name}'s teacher account?`, {
      description: "This cannot be undone. Teachers with classes or authored content on record can't be deleted — suspend them instead.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    setDeletingId(t.id);
    const res = await fetch(`/api/admin/mentors/${t.id}`, { method: "DELETE" });
    setDeletingId(null);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      toast.error(body?.error ?? "Could not delete this teacher.");
      return;
    }
    toast.success("Teacher account deleted");
    mutate((prev) => (prev ? { ...prev, mentors: prev.mentors.filter((m) => m.id !== t.id), total: prev.total - 1 } : prev));
    invalidateApi("/api/admin/mentors");
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Teachers"
        description="Onboarded teachers with their subjects, workload, classes and feedback. Applications in progress are under Teacher Onboarding."
        action={
          <Button href="/admin/mentors/capacity" size="sm" variant="secondary-outline">
            <BarChart3 className="h-4 w-4" aria-hidden /> Capacity &amp; demand
          </Button>
        }
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-3 sm:p-4">
        <Input placeholder="Search name, email, phone, M001 or T001" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search teachers" />
        <div className="flex flex-wrap gap-2">
          <select aria-label="Status" className={sel} value={url.get("status")} onChange={(e) => url.set({ status: e.target.value })}>
            <option value="">Status: all onboarded</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <select aria-label="Subject" className={sel} value={url.get("subjectId")} onChange={(e) => url.set({ subjectId: e.target.value })}>
            <option value="">Subject: all</option>
            {options?.subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select aria-label="Class" className={sel} value={url.get("gradeId")} onChange={(e) => url.set({ gradeId: e.target.value })}>
            <option value="">Class: all</option>
            {options?.grades.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
          <select aria-label="Availability" className={sel} value={url.get("availability")} onChange={(e) => url.set({ availability: e.target.value })}>
            <option value="">Availability: any</option>
            <option value="declared">Declared</option>
            <option value="none">Not declared</option>
          </select>
          <select aria-label="Sort" className={sel} value={url.get("sort")} onChange={(e) => url.set({ sort: e.target.value })}>
            <option value="">Sort: name</option>
            <option value="students">Most students</option>
            <option value="completed">Most classes completed (this page)</option>
            <option value="rating">Best rated (this page)</option>
            <option value="newest">Newest</option>
          </select>
        </div>
      </div>

      {teachers === null ? (
        <SkeletonTable rows={6} cols={6} />
      ) : teachers.length === 0 ? (
        <EmptyState icon={q ? Search : GraduationCap} title="No teachers found" description="Try a different search or filter." />
      ) : (
        <>
          <ul className="flex flex-col gap-3 md:hidden">
            {teachers.map((t) => (
              <li key={t.id}>
                <Link href={`/admin/mentors/${t.id}`} className="block rounded-2xl border border-border bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-ink">{t.user.name}</div>
                      <div className="text-xs font-medium text-muted">
                        {t.teacherCode ?? "No master ID"}
                        {t.lead ? ` · lead ${t.lead.leadCode}` : ""}
                      </div>
                      <div className="text-xs text-muted">{t.subjects.map((s) => s.name).join(", ") || "No subjects"}</div>
                    </div>
                    <Badge tone={STATUS_TONE[t.status] ?? "outline"}>{t.status}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    <span>{t.stats.activeStudents} students</span>
                    <span>{t.stats.upcoming} upcoming</span>
                    <span>{t.stats.completed} completed</span>
                    <span>{t.stats.averageRating != null ? `★ ${t.stats.averageRating}` : "No reviews"}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-2xl border border-border bg-white md:block">
            <table className="w-full min-w-[1200px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                  <th className="px-3 py-3 font-medium">Master ID</th>
                  <th className="px-3 py-3 font-medium">Teacher</th>
                  <th className="px-3 py-3 font-medium">Subjects</th>
                  <th className="px-3 py-3 font-medium">Classes</th>
                  <th className="px-3 py-3 font-medium">Qualification</th>
                  <th className="px-3 py-3 font-medium">Exp.</th>
                  <th className="px-3 py-3 font-medium">Availability</th>
                  <th className="px-3 py-3 font-medium">Students</th>
                  <th className="px-3 py-3 font-medium">Upcoming</th>
                  <th className="px-3 py-3 font-medium">Completed</th>
                  <th className="px-3 py-3 font-medium">Feedback</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody>
                {teachers.map((t) => (
                  <tr
                    key={t.id}
                    className="cursor-pointer border-b border-border align-top last:border-0 hover:bg-surface"
                    onClick={() => router.push(`/admin/mentors/${t.id}`)}
                  >
                    <td className="whitespace-nowrap px-3 py-3">
                      <div className="font-semibold text-ink">{t.teacherCode ?? "—"}</div>
                      <div className="text-xs text-muted" title="Original Teacher Lead ID">{t.lead ? `Lead ${t.lead.leadCode}` : "No lead"}</div>
                      {t.onboardedAt ? <div className="text-xs text-muted-2">{new Date(t.onboardedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</div> : null}
                    </td>
                    <td className="px-3 py-3">
                      <Link href={`/admin/mentors/${t.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink hover:underline">
                        {t.user.name}
                      </Link>
                      <div className="text-xs text-muted">{t.user.email}</div>
                      {t.phone ? <div className="text-xs text-muted">{t.phone}</div> : null}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">{t.subjects.map((s) => s.name).join(", ") || "—"}</td>
                    <td className="px-3 py-3 text-xs text-muted">{t.grades.map((g) => g.name).join(", ") || "—"}</td>
                    <td className="px-3 py-3 text-xs text-muted">{t.highestQualification ?? t.degree ?? "—"}</td>
                    <td className="px-3 py-3 text-xs text-muted">{t.yearsExperience != null ? `${t.yearsExperience} yrs` : "—"}</td>
                    <td className="px-3 py-3 text-xs">
                      {t._count.availability > 0 ? (
                        <span className="text-lime-deep">{t._count.availability} window{t._count.availability === 1 ? "" : "s"}</span>
                      ) : (
                        <span className="text-amber-700">Not declared</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-ink">
                      {t.stats.activeStudents}
                      {t.maxStudents != null ? <span className="text-muted"> / {t.maxStudents}</span> : null}
                    </td>
                    <td className="px-3 py-3 text-xs text-ink">{t.stats.upcoming}</td>
                    <td className="px-3 py-3 text-xs text-ink">{t.stats.completed}</td>
                    <td className="px-3 py-3 text-xs">
                      {t.stats.averageRating != null ? (
                        <span className="inline-flex items-center gap-1 text-ink">
                          <Star className="h-3.5 w-3.5 fill-current text-amber-500" aria-hidden />
                          {t.stats.averageRating} <span className="text-muted">({t.stats.reviewCount})</span>
                        </span>
                      ) : (
                        <span className="text-muted-2">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={STATUS_TONE[t.status] ?? "outline"}>{t.status}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={`/admin/mentors/${t.id}?tab=application`}
                        title="Application, documents & onboarding record"
                        aria-label={`View application and documents for ${t.user.name}`}
                        className="inline-flex rounded-md p-2 text-muted hover:bg-surface hover:text-ink"
                      >
                        <FileText className="h-4 w-4" aria-hidden />
                      </Link>
                      <button
                        type="button"
                        title="Delete teacher"
                        aria-label={`Delete teacher ${t.user.name}`}
                        disabled={deletingId === t.id}
                        onClick={() => deleteTeacher(t)}
                        className="rounded-md p-2 text-muted hover:bg-error/10 hover:text-error disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-sm text-muted">
            <span>
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, data!.total)} of {data!.total}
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
