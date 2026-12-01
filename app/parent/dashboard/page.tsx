"use client";

import { CalendarClock, GraduationCap } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";
import { ParentChildPicker, useParentChildren } from "@/components/dashboard/ParentChildPicker";
import { classLabel } from "@/lib/matching/classes";
import { cn } from "@/lib/cn";

type Overview = {
  student: {
    id: string;
    grade: string | null;
    board: string | null;
    school: string | null;
    user: { name: string };
    requirements: { id: string; subject: { name: string }; assignedMentor: { user: { name: string } } | null }[];
  };
  upcoming: { id: string; scheduledAt: string; durationMinutes: number; plannedTopic: string | null; subject: { name: string }; mentor: { user: { name: string } } }[];
  recent: { id: string; scheduledAt: string; status: string; subject: { name: string }; mentor: { user: { name: string } }; report: { attendance: string; topicsCovered: string[] } | null }[];
  classes: { completed: number; missed: number; cancelled: number; scheduled: number; attendancePercent: number | null };
  results: { id: string; title: string; percentage: number; publishedAt: string }[];
  packages: { id: string; name: string; status: string; classesPurchased: number; classesCompleted: number; classesRemaining: number }[];
};

function when(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export default function ParentDashboardPage() {
  const { children, selectedId, choose } = useParentChildren();
  const { data } = useApi<Overview>(selectedId ? `/api/parent/children/${selectedId}` : null);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Your child's learning" description="Classes, teachers, attendance and results — updated as teachers record each class." />
      <ParentChildPicker childList={children} selectedId={selectedId} onChoose={choose} />
      {selectedId && !data ? <SkeletonList rows={4} /> : null}
      {data ? (
        <>
          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="text-lg font-semibold text-ink">{data.student.user.name}</h2>
            <p className="text-sm text-muted">{[classLabel(data.student.grade), data.student.board, data.student.school].filter((x) => x && x !== "—").join(" · ")}</p>
            <ul className="mt-3 flex flex-col gap-1.5">
              {data.student.requirements.map((r) => (
                <li key={r.id} className="flex items-center gap-2 text-sm">
                  <GraduationCap className="h-4 w-4 text-muted" aria-hidden />
                  <span className="font-medium text-ink">{r.subject.name}</span>
                  <span className="text-muted">— {r.assignedMentor?.user.name ?? "teacher being assigned"}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Attendance" value={data.classes.attendancePercent != null ? `${data.classes.attendancePercent}%` : "—"} />
            <Tile label="Classes completed" value={data.classes.completed} />
            <Tile label="Upcoming" value={data.classes.scheduled} />
            <Tile label="Missed" value={data.classes.missed} />
          </div>

          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="mb-3 font-semibold text-ink">Upcoming classes</h2>
            {data.upcoming.length === 0 ? (
              <p className="text-sm text-muted-2">No classes scheduled right now.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {data.upcoming.map((c) => (
                  <li key={c.id} className="flex items-start gap-3 py-3">
                    <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                    <div>
                      <div className="text-sm font-medium text-ink">{c.subject.name} with {c.mentor.user.name}</div>
                      <div className="text-xs text-muted">{when(c.scheduledAt)} · {c.durationMinutes} min{c.plannedTopic ? ` · ${c.plannedTopic}` : ""}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-border bg-white p-5">
              <h2 className="mb-3 font-semibold text-ink">Recent classes</h2>
              {data.recent.length === 0 ? (
                <p className="text-sm text-muted-2">No completed classes yet.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border text-sm">
                  {data.recent.map((c) => (
                    <li key={c.id} className="py-2.5">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium text-ink">{c.subject.name}</span>
                        <span className={cn("text-xs", c.report?.attendance === "ABSENT" || c.status === "NO_SHOW" ? "text-error" : "text-muted")}>
                          {c.report ? c.report.attendance.toLowerCase() : c.status === "NO_SHOW" ? "missed" : "completed"}
                        </span>
                      </div>
                      <div className="text-xs text-muted">{when(c.scheduledAt)} · {c.mentor.user.name}</div>
                      {c.report?.topicsCovered.length ? <div className="text-xs text-ink">Covered: {c.report.topicsCovered.join(", ")}</div> : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-2xl border border-border bg-white p-5">
              <h2 className="mb-3 font-semibold text-ink">Test results</h2>
              {data.results.length === 0 ? (
                <p className="text-sm text-muted-2">No published results yet.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border text-sm">
                  {data.results.map((r) => (
                    <li key={r.id} className="flex justify-between gap-2 py-2.5">
                      <span className="text-ink">{r.title}</span>
                      <span className="font-semibold text-ink">{Math.round(r.percentage)}%</span>
                    </li>
                  ))}
                </ul>
              )}
              {data.packages[0] ? (
                <p className="mt-4 rounded-xl bg-surface p-3 text-sm text-ink">
                  Package <strong>{data.packages[0].name}</strong>: {data.packages[0].classesCompleted} of {data.packages[0].classesPurchased} classes done,{" "}
                  {data.packages[0].classesRemaining} remaining.
                </p>
              ) : null}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <div className="text-xs text-muted-2">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-ink">{value}</div>
    </div>
  );
}
