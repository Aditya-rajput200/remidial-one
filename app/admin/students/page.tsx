"use client";

import { useState } from "react";
import { UsersRound, Search, UserPlus, Trash2 } from "lucide-react";
import { useApi, useDebouncedValue, invalidateApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { cn } from "@/lib/cn";
import { confirmToast, toast } from "@/lib/toast";

type StudentRow = {
  id: string;
  grade: string | null;
  board: string | null;
  onboardedAt: string | null;
  user: { name: string; email: string; status: string };
  assignedCounsellor: { id: string; name: string } | null;
  requirements: {
    id: string;
    subject: { name: string };
    assignedMentor: { id: string; user: { name: string } } | null;
  }[];
  _count: { bookings: number; parentLinks: number };
};

const STATUS_TONE: Record<string, "lime" | "ink" | "outline"> = {
  ACTIVE: "lime",
  PENDING_VERIFICATION: "outline",
  SUSPENDED: "ink",
  DISABLED: "ink",
};

const SCOPES = [
  { key: "mine", label: "My students" },
  { key: "unassigned", label: "Unassigned" },
  { key: "all", label: "All" },
] as const;

export default function AdminStudentsPage() {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<(typeof SCOPES)[number]["key"]>("all");
  const debouncedQ = useDebouncedValue(q);

  const params = new URLSearchParams({ scope });
  if (debouncedQ) params.set("q", debouncedQ);
  const { data, mutate } = useApi<{ students: StudentRow[]; total: number }>(
    `/api/counsellor/students?${params.toString()}`,
    { keepPreviousData: true },
  );
  const students = data?.students ?? null;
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
    mutate((prev) =>
      prev ? { students: prev.students.filter((s) => s.id !== student.id), total: Math.max(0, prev.total - 1) } : prev,
    );
    invalidateApi("/api/counsellor/students");
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Students"
        description="Enrolled students, their subjects, and the teacher assigned to each."
        action={
          <Button href="/admin/students/new" variant="primary-lime" size="sm" className="gap-1.5">
            <UserPlus className="h-4 w-4" aria-hidden />
            New student
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-full border border-border bg-white p-1">
          {SCOPES.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setScope(option.key)}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-150",
                scope === option.key ? "bg-ink text-white" : "text-muted hover:text-ink",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <Input
          placeholder="Search name, email or phone"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs"
        />
      </div>


      {students === null ? (
        <SkeletonTable rows={6} cols={5} />
      ) : students.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                <th className="px-4 py-3 font-medium">Student</th>
                <th className="px-4 py-3 font-medium">Class</th>
                <th className="px-4 py-3 font-medium">Subjects &amp; teachers</th>
                <th className="px-4 py-3 font-medium">Counsellor</th>
                <th className="px-4 py-3 font-medium">Parent</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id} className="border-b border-border last:border-0 align-top">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{student.user.name}</div>
                    <div className="text-xs text-muted">{student.user.email}</div>
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {student.grade ?? "—"}
                    {student.board ? <div className="text-xs text-muted-2">{student.board}</div> : null}
                  </td>
                  <td className="px-4 py-3">
                    {student.requirements.length === 0 ? (
                      <span className="text-xs text-muted-2">No subjects yet</span>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {student.requirements.map((requirement) => (
                          <li key={requirement.id} className="text-xs">
                            <span className="font-medium text-ink">{requirement.subject.name}</span>
                            {requirement.assignedMentor ? (
                              <span className="text-muted"> — {requirement.assignedMentor.user.name}</span>
                            ) : (
                              <span className="text-error"> — no teacher</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted">{student.assignedCounsellor?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-muted">{student._count.parentLinks > 0 ? "Linked" : "—"}</td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS_TONE[student.user.status] ?? "outline"}>{student.user.status}</Badge>
                    {!student.onboardedAt ? (
                      <div className="mt-1 text-xs text-muted-2">Not onboarded</div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button href={`/admin/students/${student.id}`} size="sm" variant="secondary-outline">
                        Manage
                      </Button>
                      <button
                        type="button"
                        title="Delete student"
                        aria-label={`Delete student ${student.user.name}`}
                        disabled={deletingId === student.id}
                        onClick={() => deleteStudent(student)}
                        className="rounded-md p-2 text-muted hover:bg-error/10 hover:text-error disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={q ? Search : UsersRound}
          title="No students found"
          description={
            q
              ? "Try a different search."
              : scope === "mine"
                ? "No students are assigned to you yet. Switch to All, or onboard a new student."
                : "Onboard a student to get started."
          }
          action={
            !q ? (
              <Button href="/admin/students/new" variant="primary-black">
                New student
              </Button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
