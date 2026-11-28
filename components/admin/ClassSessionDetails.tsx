"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Pencil, ShieldCheck, Users } from "lucide-react";
import { fetchJson, invalidateApi, useApi } from "@/lib/client/apiCache";
import type { SessionSummary } from "@/lib/classes/sessionDetails";
import { formatClassTime } from "@/lib/time/platform";
import { Badge } from "@/components/ui/Badge";
import { JoinAsModeratorButtons } from "@/components/admin/JoinAsModeratorButtons";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";

type Details = {
  class: {
    id: string;
    status: string;
    scheduledAt: string;
    durationMinutes: number;
    gradeLabel: string | null;
    plannedTopic: string | null;
    seriesId: string | null;
    cancelReason: string | null;
    rescheduleReason: string | null;
    actualStartedAt: string | null;
    actualEndedAt: string | null;
    completedAt: string | null;
    score: number | null;
    subjectName: string;
    studentId: string;
    studentName: string;
    mentorName: string;
    scheduledByName: string | null;
    package: { id: string; name: string; status: string } | null;
    homeworkCount: number;
    noteCount: number;
  };
  session: SessionSummary;
  report: {
    attendance: "PRESENT" | "LATE" | "ABSENT";
    topicsCovered: string[];
    summary: string | null;
    understanding: number | null;
    participation: number | null;
    remarks: string | null;
    submittedAt: string;
  } | null;
  moderatorAccess: { action: string; at: string; by: string; reason: string | null; mode: "visible" | "hidden" | null }[];
};

const ROLE_LABEL = { teacher: "Teacher", student: "Student", moderator: "Moderator" } as const;
const ATTENDANCE = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent" } as const;

export function ClassSessionDetails({
  classId,
  canEditTopic,
  canModerate,
  timezone,
}: {
  classId: string;
  canEditTopic: boolean;
  /** Holds meetings.join_any — may enter the class visibly or invisibly. */
  canModerate: boolean;
  timezone: string;
}) {
  const key = `/api/classes/${classId}/details`;
  const { data, error } = useApi<Details>(key);

  if (error) return <EmptyState icon={Users} title="Class not found" description={error} />;
  if (!data) return <Skeleton className="h-96 w-full rounded-2xl" />;

  const { class: klass, session, report, moderatorAccess } = data;
  const time = (iso: string) =>
    new Intl.DateTimeFormat("en-IN", { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-ink">{klass.subjectName}</h2>
          <Badge tone={klass.status === "COMPLETED" ? "lime" : "outline"}>
            {klass.status === "NO_SHOW" ? "missed" : klass.status.toLowerCase()}
          </Badge>
          {klass.seriesId ? <Badge tone="outline">part of a timetable</Badge> : null}
        </div>
        <p className="text-sm text-muted">
          <Link href={`/admin/students/${klass.studentId}`} className="font-medium text-ink underline underline-offset-4">
            {klass.studentName}
          </Link>{" "}
          with {klass.mentorName}
          {klass.gradeLabel ? ` · ${klass.gradeLabel}` : ""}
        </p>
        <p className="text-sm text-muted">
          {formatClassTime(new Date(klass.scheduledAt), timezone)} · {klass.durationMinutes} min scheduled
          {klass.scheduledByName ? ` · scheduled by ${klass.scheduledByName}` : ""}
        </p>
        <TopicEditor
          classId={klass.id}
          topic={klass.plannedTopic}
          editable={canEditTopic && (klass.status === "CONFIRMED" || klass.status === "PENDING")}
          onSaved={() => invalidateApi(key)}
        />
        {canModerate && (klass.status === "CONFIRMED" || klass.status === "PENDING") ? (
          <div className="flex flex-wrap gap-2 pt-1">
            <JoinAsModeratorButtons classId={klass.id} />
          </div>
        ) : null}
        <p className="text-xs text-muted">
          Package: {klass.package ? `${klass.package.name} (${klass.package.status.toLowerCase()})` : "not covered by a package"}
          {klass.cancelReason ? ` · cancelled: ${klass.cancelReason}` : ""}
          {klass.rescheduleReason ? ` · moved: ${klass.rescheduleReason}` : ""}
        </p>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
        <h3 className="text-base font-semibold text-ink">In the room</h3>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Fact label="Participants" value={String(session.participantCount)} />
          <Fact label="Student joined" value={session.studentPresent ? "Yes" : "No"} />
          <Fact label="Teacher joined" value={session.teacherPresent ? "Yes" : "No"} />
          <Fact
            label="Together"
            value={`${session.togetherMinutes} of ${session.scheduledMinutes} min`}
            hint="Teacher and student both connected"
          />
        </dl>

        {session.participants.length === 0 ? (
          <p className="text-sm text-muted">Nobody has joined this class&apos;s room.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-2">
                  <th className="py-2 pr-3 font-medium">Who</th>
                  <th className="py-2 pr-3 font-medium">First joined</th>
                  <th className="py-2 pr-3 font-medium">Last left</th>
                  <th className="py-2 pr-3 font-medium">Minutes</th>
                  <th className="py-2 pr-3 font-medium">Joins</th>
                  <th className="py-2 font-medium">Late by</th>
                </tr>
              </thead>
              <tbody>
                {session.participants.map((participant) => (
                  <tr key={participant.userId} className="border-b border-border last:border-0">
                    <td className="py-2.5 pr-3">
                      <span className="font-medium text-ink">{participant.name}</span>{" "}
                      <span className="text-xs text-muted">{ROLE_LABEL[participant.role]}</span>
                      {participant.stillConnected ? <Badge tone="lime" className="ml-2">live</Badge> : null}
                    </td>
                    <td className="py-2.5 pr-3 text-muted">{time(participant.firstJoinAt)}</td>
                    <td className="py-2.5 pr-3 text-muted">{participant.lastLeftAt ? time(participant.lastLeftAt) : "—"}</td>
                    <td className="py-2.5 pr-3 text-ink">{participant.connectedMinutes}</td>
                    <td className="py-2.5 pr-3 text-muted">{participant.joins}</td>
                    <td className="py-2.5 text-muted">
                      {participant.role === "moderator" ? "—" : participant.lateByMinutes > 0 ? `${participant.lateByMinutes} min` : "on time"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted">
          From the join/leave log. A connection that dropped without saying goodbye is counted up to the room&apos;s close.
        </p>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
        <h3 className="text-base font-semibold text-ink">Teacher&apos;s report</h3>
        {report ? (
          <>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Fact label="Attendance" value={ATTENDANCE[report.attendance]} />
              <Fact label="Understanding" value={report.understanding ? `${report.understanding}/5` : "—"} />
              <Fact label="Participation" value={report.participation ? `${report.participation}/5` : "—"} />
              <Fact label="Score" value={klass.score ? `${klass.score}/10` : "—"} />
            </dl>
            {report.topicsCovered.length > 0 ? (
              <p className="text-sm text-ink">
                <span className="text-muted">Covered: </span>
                {report.topicsCovered.join(", ")}
              </p>
            ) : null}
            {report.summary ? <p className="whitespace-pre-wrap text-sm text-muted">{report.summary}</p> : null}
            {report.remarks ? <p className="rounded-xl bg-surface p-3 text-sm text-ink">{report.remarks}</p> : null}
            <p className="text-xs text-muted">
              Filed {new Date(report.submittedAt).toLocaleString("en-IN")} · {klass.homeworkCount} homework ·{" "}
              {klass.noteCount} file{klass.noteCount === 1 ? "" : "s"}
            </p>
            {report.attendance !== "ABSENT" && !session.studentPresent ? (
              <p className="text-xs font-medium text-error">
                The teacher marked the student present, but the room log has no join from the student.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-muted">Not filed yet.</p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-ink">
          <ShieldCheck className="h-4 w-4" aria-hidden />
          Moderator access
        </h3>
        {moderatorAccess.length === 0 ? (
          <p className="text-sm text-muted">No moderator has entered or tried to enter this class.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border text-sm">
            {moderatorAccess.map((entry, index) => (
              <li key={index} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="text-ink">
                  {entry.by}{" "}
                  <span className="text-muted">
                    {entry.action === "MEETING_JOINED"
                      ? entry.mode === "hidden"
                        ? "observed invisibly"
                        : "joined visibly as moderator"
                      : `was refused (${entry.reason ?? "outside window"})`}
                  </span>
                </span>
                <span className="text-xs text-muted">{new Date(entry.at).toLocaleString("en-IN")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TopicEditor({
  classId,
  topic,
  editable,
  onSaved,
}: {
  classId: string;
  topic: string | null;
  editable: boolean;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(topic ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    try {
      await fetchJson(`/api/classes/${classId}/topic`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plannedTopic: value.trim() || null }),
      });
      setEditing(false);
      invalidateApi("/api/calendar");
      onSaved();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Couldn't save the topic.");
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={200}
            autoFocus
            aria-label="Planned topic"
            className="h-9 min-w-0 flex-1 rounded-lg border border-border px-3 text-sm text-ink focus:border-ink/40 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-ink px-3 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Check className="h-3.5 w-3.5" aria-hidden />
            {busy ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setEditing(false)} className="text-xs font-semibold text-muted hover:text-ink">
            Cancel
          </button>
        </div>
        {error ? <p className="text-xs font-medium text-error">{error}</p> : null}
      </div>
    );
  }

  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted">Topic:</span>
      <span className={topic ? "text-ink" : "text-muted-2"}>{topic || "Not set"}</span>
      {editable ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-ink underline underline-offset-4"
        >
          <Pencil className="h-3 w-3" aria-hidden />
          {topic ? "Change" : "Assign topic"}
        </button>
      ) : null}
    </p>
  );
}

function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
      {hint ? <dd className="text-[11px] text-muted-2">{hint}</dd> : null}
    </div>
  );
}
