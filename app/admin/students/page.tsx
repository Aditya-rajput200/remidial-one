"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UsersRound, Search, UserPlus, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import { useApi, useDebouncedValue, invalidateApi } from "@/lib/client/apiCache";
import { useUrlState } from "@/lib/client/useUrlState";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Segmented, formatDate } from "@/components/admin/leads/LeadUi";
import { classLabel } from "@/lib/matching/classes";
import { confirmToast, toast } from "@/lib/toast";
import { cn } from "@/lib/cn";

type StudentRow = {
  id: string;
  studentCode: string;
  grade: string | null;
  board: string | null;
  phone: string | null;
  onboardedAt: string | null;
  user: { name: string; email: string; status: string };
  assignedCounsellor: { id: string; name: string } | null;
  requirements: { id: string; subject: { name: string }; assignedMentor: { id: string; user: { name: string } } | null }[];
  _count: { bookings: number; parentLinks: number };
  packages: { name: string; status: string }[];
  bookings: { scheduledAt: string; subject: { name: string } }[];
  parentLinks: { parent: { user: { name: string } } }[];
  classesCompleted: number;
};

type Options = { subjects: { id: string; name: string }[]; mentors: { id: string; name: string }[] };

const STATUS_TONE: Record<string, "lime" | "ink" | "outline"> = { ACTIVE: "lime", PENDING_VERIFICATION: "outline", SUSPENDED: "ink", DISABLED: "ink" };
const PAY_STYLE: Record<string, string> = {
  ACTIVE: "text-lime-deep",
  AWAITING_PAYMENT: "text-amber-700",
  DRAFT: "text-muted",
  EXHAUSTED: "text-muted",
  EXPIRED: "text-error",
};
const PAGE_SIZE = 25;
const sel = "h-10 rounded-full border border-border bg-white px-3 pr-8 text-sm text-ink";

export default function AdminStudentsPage() {
  return (
    <Suspense fallback={<SkeletonTable rows={6} cols={5} />}>
      <StudentsView />
    </Suspense>
  );
}

function StudentsView() {
  const router = useRouter();
  const url = useUrlState();
  const scope = url.get("scope", "all");
  const page = Math.max(1, Number(url.get("page", "1")) || 1);
  const [q, setQ] = useState(url.get("q"));
  const debouncedQ = useDebouncedValue(q, 300);
  useEffect(() => {
    if (debouncedQ !== url.get("q")) url.set({ q: debouncedQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const params = new URLSearchParams({ scope, limit: String(PAGE_SIZE), offset: String((page - 1) * PAGE_SIZE) });
  for (const k of ["q", "subjectId", "mentorId", "grade", "status", "payment", "enrolledFrom", "enrolledTo"]) if (url.get(k)) params.set(k, url.get(k));
  const { data, mutate } = useApi<{ students: StudentRow[]; total: number }>(`/api/counsellor/students?${params.toString()}`, { keepPreviousData: true });
  const { data: options } = useApi<Options>("/api/counsellor/options");
  const students = data?.students ?? null;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function deleteStudent(student: StudentRow) {
    const ok = await confirmToast(`Delete ${student.user.name}'s student account?`, {
      description:
        "This cannot be undone. Students with classes, packages, payments or test attempts on record can't be deleted — disable the account instead. Linked parent accounts are kept.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    setDeletingId(student.id);
    const res = await fetch(`/api/counsellor/students/${student.id}`, { method: "DELETE" });
    setDeletingId(null);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      toast.error(body?.error ?? "Could not delete this student.");
      return;
    }
    toast.success("Student account deleted");
    mutate((prev) => (prev ? { students: prev.students.filter((s) => s.id !== student.id), total: Math.max(0, prev.total - 1) } : prev));
    invalidateApi("/api/counsellor/students");
  }

  const filtered = ["subjectId", "mentorId", "grade", "status", "payment", "enrolledFrom", "enrolledTo"].some((k) => url.get(k));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Students"
        description="Enrolled students with their subjects, teachers, package, classes and payment status."
        action={
          <Button href="/admin/students/new" variant="primary-lime" size="sm" className="gap-1.5">
            <UserPlus className="h-4 w-4" aria-hidden />
            New student
          </Button>
        }
      />

      <Segmented
        value={scope}
        onChange={(k) => url.set({ scope: k === "all" ? null : k })}
        options={[
          { key: "all", label: "All" },
          { key: "mine", label: "My students" },
          { key: "unassigned", label: "No counsellor" },
        ]}
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-3 sm:p-4">
        <Input placeholder="Search student ID (A01), name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Class (e.g. 8)" value={url.get("grade")} onChange={(e) => url.set({ grade: e.target.value })} aria-label="Class" className="h-10 w-32 rounded-full" />
          <select aria-label="Subject" className={sel} value={url.get("subjectId")} onChange={(e) => url.set({ subjectId: e.target.value })}>
            <option value="">Subject: all</option>
            {options?.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select aria-label="Teacher" className={sel} value={url.get("mentorId")} onChange={(e) => url.set({ mentorId: e.target.value })}>
            <option value="">Teacher: all</option>
            {options?.mentors.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select aria-label="Account status" className={sel} value={url.get("status")} onChange={(e) => url.set({ status: e.target.value })}>
            <option value="">Active &amp; inactive</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <select aria-label="Payment" className={sel} value={url.get("payment")} onChange={(e) => url.set({ payment: e.target.value })}>
            <option value="">Payment: any</option>
            <option value="paid">Paid package</option>
            <option value="awaiting">Awaiting payment</option>
            <option value="none">No package</option>
          </select>
          <label className="flex items-center gap-1 text-xs text-muted">
            Enrolled
            <Input type="date" value={url.get("enrolledFrom")} onChange={(e) => url.set({ enrolledFrom: e.target.value })} aria-label="Enrolled from" className="h-10 w-auto" />
            –
            <Input type="date" value={url.get("enrolledTo")} onChange={(e) => url.set({ enrolledTo: e.target.value })} aria-label="Enrolled to" className="h-10 w-auto" />
          </label>
          {filtered ? (
            <button type="button" className="px-2 text-sm text-muted hover:text-ink hover:underline" onClick={() => url.set({ subjectId: null, mentorId: null, grade: null, status: null, payment: null, enrolledFrom: null, enrolledTo: null })}>
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {students === null ? (
        <SkeletonTable rows={6} cols={5} />
      ) : students.length === 0 ? (
        <EmptyState
          icon={q || filtered ? Search : UsersRound}
          title="No students found"
          description={q || filtered ? "Try a different search or clear the filters." : scope === "mine" ? "No students are assigned to you yet." : "Onboard a student to get started."}
          action={!q && !filtered ? <Button href="/admin/students/new" variant="primary-black">New student</Button> : undefined}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3 md:hidden">
            {students.map((s) => (
              <li key={s.id}>
                <Link href={`/admin/students/${s.id}`} className="block rounded-2xl border border-border bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-ink">
                        <span className="mr-1.5 font-mono text-xs text-muted">{s.studentCode}</span>
                        {s.user.name}
                      </div>
                      <div className="text-xs text-muted">{classLabel(s.grade)} · {s.requirements.map((r) => r.subject.name).join(", ") || "No subjects"}</div>
                    </div>
                    <Badge tone={STATUS_TONE[s.user.status] ?? "outline"}>{s.user.status === "ACTIVE" ? "Active" : "Inactive"}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    <span>{s.packages[0] ? `${s.packages[0].name} · ${s.packages[0].status.replace(/_/g, " ").toLowerCase()}` : "No package"}</span>
                    <span>{s.classesCompleted} completed</span>
                    <span>Next: {s.bookings[0] ? formatDate(s.bookings[0].scheduledAt, true) : "—"}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-2xl border border-border bg-white md:block">
            <table className="w-full min-w-[1150px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                  <th className="px-3 py-3 font-medium">ID</th>
                  <th className="px-3 py-3 font-medium">Student</th>
                  <th className="px-3 py-3 font-medium">Parent</th>
                  <th className="px-3 py-3 font-medium">Class</th>
                  <th className="px-3 py-3 font-medium">Subjects &amp; teachers</th>
                  <th className="px-3 py-3 font-medium">Package</th>
                  <th className="px-3 py-3 font-medium">Completed</th>
                  <th className="px-3 py-3 font-medium">Upcoming class</th>
                  <th className="px-3 py-3 font-medium">Counsellor</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="cursor-pointer border-b border-border align-top last:border-0 hover:bg-surface" onClick={() => router.push(`/admin/students/${s.id}`)}>
                    <td className="px-3 py-3">
                      <span className="rounded-md bg-lime-soft px-2 py-0.5 font-mono text-xs font-semibold text-ink">{s.studentCode}</span>
                    </td>
                    <td className="px-3 py-3">
                      <Link href={`/admin/students/${s.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink hover:underline">{s.user.name}</Link>
                      <div className="text-xs text-muted">{s.phone ?? s.user.email}</div>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">{s.parentLinks[0]?.parent.user.name ?? "—"}</td>
                    <td className="px-3 py-3 text-xs text-muted">
                      {classLabel(s.grade)}
                      {s.board ? <div className="text-muted-2">{s.board}</div> : null}
                    </td>
                    <td className="px-3 py-3">
                      {s.requirements.length === 0 ? (
                        <span className="text-xs text-muted-2">No subjects yet</span>
                      ) : (
                        <ul className="flex flex-col gap-0.5 text-xs">
                          {s.requirements.map((r) => (
                            <li key={r.id}>
                              <span className="font-medium text-ink">{r.subject.name}</span>
                              {r.assignedMentor ? <span className="text-muted"> — {r.assignedMentor.user.name}</span> : <span className="text-error"> — no teacher</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {s.packages[0] ? (
                        <>
                          <div className="text-ink">{s.packages[0].name}</div>
                          <div className={cn(PAY_STYLE[s.packages[0].status] ?? "text-muted")}>{s.packages[0].status.replace(/_/g, " ").toLowerCase()}</div>
                        </>
                      ) : (
                        <span className="text-muted-2">None</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-ink">{s.classesCompleted}</td>
                    <td className="px-3 py-3 text-xs text-muted">
                      {s.bookings[0] ? (
                        <>
                          {formatDate(s.bookings[0].scheduledAt, true)}
                          <div className="text-muted-2">{s.bookings[0].subject.name}</div>
                        </>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">{s.assignedCounsellor?.name ?? "—"}</td>
                    <td className="px-3 py-3">
                      <Badge tone={STATUS_TONE[s.user.status] ?? "outline"}>{s.user.status === "ACTIVE" ? "Active" : s.user.status.replace(/_/g, " ").toLowerCase()}</Badge>
                      {!s.onboardedAt ? <div className="mt-1 text-xs text-muted-2">Not onboarded</div> : null}
                    </td>
                    <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        title="Delete student"
                        aria-label={`Delete student ${s.user.name}`}
                        disabled={deletingId === s.id}
                        onClick={() => deleteStudent(s)}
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
            <span>{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, data!.total)} of {data!.total}</span>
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
