"use client";

import { useState } from "react";
import Link from "next/link";
import { useApi } from "@/lib/client/apiCache";
import { Input } from "@/components/ui/Input";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Segmented, formatDate } from "@/components/admin/leads/LeadUi";
import { cn } from "@/lib/cn";

type ClassRow = {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  status: string;
  plannedTopic: string | null;
  rescheduleReason: string | null;
  cancelReason: string | null;
  subject: { id: string; name: string };
  mentor: { id: string; user: { name: string } };
  report: { attendance: string } | null;
  feedback: { overall: number } | null;
};
export type StudentClassesResponse = {
  classes: ClassRow[];
  summary: {
    scheduled: number;
    upcoming: number;
    attended: number;
    missed: number;
    cancelled: number;
    rescheduled: number;
    awaitingReport: number;
    attendancePercent: number | null;
  };
  convertedFromLead: { id: string; leadNumber: number; convertedAt: string | null; source: string | null } | null;
  filterOptions: { subjects: { id: string; name: string }[]; teachers: { id: string; name: string }[] };
};

const VIEWS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
  { key: "missed", label: "Missed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "rescheduled", label: "Rescheduled" },
  { key: "all", label: "All" },
] as const;
type View = (typeof VIEWS)[number]["key"];

function bucket(c: ClassRow): View {
  if (c.status === "CANCELLED") return "cancelled";
  if (c.status === "RESCHEDULED") return "rescheduled";
  if (c.status === "NO_SHOW" || c.report?.attendance === "ABSENT") return "missed";
  if (c.status === "COMPLETED") return "completed";
  return new Date(c.scheduledAt).getTime() >= Date.now() ? "upcoming" : "completed";
}

/** Schedule + attendance for one student, with subject/teacher/date filters. */
export function StudentClassesPanel({ studentId, mode }: { studentId: string; mode: "schedule" | "attendance" }) {
  const [subjectId, setSubjectId] = useState("");
  const [mentorId, setMentorId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [view, setView] = useState<View>("upcoming");
  const p = new URLSearchParams();
  if (subjectId) p.set("subjectId", subjectId);
  if (mentorId) p.set("mentorId", mentorId);
  if (from) p.set("from", new Date(from).toISOString());
  if (to) p.set("to", new Date(`${to}T23:59:59`).toISOString());
  const { data } = useApi<StudentClassesResponse>(`/api/admin/students/${studentId}/classes?${p.toString()}`, { keepPreviousData: true });

  if (!data) return <SkeletonTable rows={4} cols={4} />;
  const s = data.summary;
  const rows = mode === "schedule" ? data.classes.filter((c) => view === "all" || bucket(c) === view) : data.classes;
  if (mode === "schedule" && view === "upcoming") rows.reverse();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Subject" className="h-10 rounded-full border border-border bg-white px-3 text-sm" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">All subjects</option>
          {data.filterOptions.subjects.map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </select>
        <select aria-label="Teacher" className="h-10 rounded-full border border-border bg-white px-3 text-sm" value={mentorId} onChange={(e) => setMentorId(e.target.value)}>
          <option value="">All teachers</option>
          {data.filterOptions.teachers.map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </select>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className="h-10 w-auto" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className="h-10 w-auto" />
      </div>

      {mode === "attendance" ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Fig label="Attendance" value={s.attendancePercent != null ? `${s.attendancePercent}%` : "—"} hint="Attended ÷ (attended + missed)" />
          <Fig label="Scheduled (past)" value={s.scheduled} />
          <Fig label="Attended" value={s.attended} />
          <Fig label="Missed" value={s.missed} />
          <Fig label="Cancelled" value={s.cancelled} />
          <Fig label="Rescheduled" value={s.rescheduled} />
          <Fig label="Upcoming" value={s.upcoming} />
          <Fig label="Awaiting teacher report" value={s.awaitingReport} />
        </div>
      ) : (
        <Segmented value={view} onChange={setView} options={VIEWS.map((v) => ({ ...v, count: v.key === "all" ? data.classes.length : data.classes.filter((c) => bucket(c) === v.key).length }))} />
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-muted-2">No classes here.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                <th className="px-3 py-2 font-medium">When</th>
                <th className="px-3 py-2 font-medium">Subject</th>
                <th className="px-3 py-2 font-medium">Teacher</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Attendance</th>
                <th className="px-3 py-2 font-medium">Feedback</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 150).map((c) => (
                <tr key={c.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2">
                    <Link href={`/admin/classes/${c.id}`} className="text-ink hover:underline">{formatDate(c.scheduledAt, true)}</Link>
                    {c.plannedTopic ? <div className="text-xs text-muted">{c.plannedTopic}</div> : null}
                  </td>
                  <td className="px-3 py-2 text-ink">{c.subject.name}</td>
                  <td className="px-3 py-2 text-muted">{c.mentor.user.name}</td>
                  <td className="px-3 py-2 text-xs">
                    {c.status.replace(/_/g, " ").toLowerCase()}
                    {c.cancelReason || c.rescheduleReason ? <div className="text-muted">{c.cancelReason ?? c.rescheduleReason}</div> : null}
                  </td>
                  <td className={cn("px-3 py-2 text-xs", c.report?.attendance === "ABSENT" && "text-error")}>
                    {c.report ? c.report.attendance.toLowerCase() : "—"}
                  </td>
                  <td className="px-3 py-2 text-xs">{c.feedback ? `${c.feedback.overall}/5` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Fig({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="text-xs text-muted-2">{label}</div>
      <div className="mt-0.5 text-xl font-semibold text-ink">{value}</div>
      {hint ? <div className="text-[11px] text-muted">{hint}</div> : null}
    </div>
  );
}
