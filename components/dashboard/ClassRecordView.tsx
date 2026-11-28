"use client";

import { Download, FileText } from "lucide-react";
import type { ClassRecord } from "@/lib/classes/reports";
import { formatClassTime } from "@/lib/time/platform";
import { Badge } from "@/components/ui/Badge";

const ATTENDANCE = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent" } as const;

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Header for any class record: subject, who, when, planned topic. */
export function ClassRecordHeader({ record, timezone }: { record: ClassRecord; timezone: string }) {
  const { booking } = record;
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-ink">{booking.subject.name}</h2>
        <Badge tone={booking.status === "COMPLETED" ? "lime" : "outline"}>
          {booking.status === "NO_SHOW" ? "missed" : booking.status.toLowerCase()}
        </Badge>
      </div>
      <p className="text-sm text-muted">
        {booking.studentName} with {booking.mentorName}
        {booking.gradeLabel ? ` · ${booking.gradeLabel}` : ""}
      </p>
      <p className="text-sm text-muted">
        {formatClassTime(new Date(booking.scheduledAt), timezone)} · {booking.durationMinutes} min
      </p>
      <p className="text-sm">
        <span className="text-muted">Planned topic: </span>
        <span className={booking.plannedTopic ? "text-ink" : "text-muted-2"}>
          {booking.plannedTopic || "None set"}
        </span>
      </p>
    </div>
  );
}

/** The filed report, homework and shared files — read-only. */
export function ClassRecordView({ record, timezone }: { record: ClassRecord; timezone: string }) {
  const { report } = record;

  return (
    <div className="flex flex-col gap-5">
      <ClassRecordHeader record={record} timezone={timezone} />

      {report ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-ink">Teacher&apos;s report</h3>
            <p className="text-xs text-muted">
              {report.submittedByName ? `${report.submittedByName} · ` : ""}
              {new Date(report.submittedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Fact label="Attendance" value={ATTENDANCE[report.attendance]} />
            <Fact label="Understanding" value={report.understanding ? `${report.understanding}/5` : "—"} />
            <Fact label="Participation" value={report.participation ? `${report.participation}/5` : "—"} />
            <Fact label="Score" value={record.booking.score ? `${record.booking.score}/10` : "—"} />
          </dl>

          {report.topicsCovered.length > 0 ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-2">Topics covered</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {report.topicsCovered.map((topic) => (
                  <Badge key={topic} tone="outline" className="normal-case">
                    {topic}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          {report.summary ? <Block label="What we did" text={report.summary} /> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {report.strengths ? <Block label="Strengths" text={report.strengths} /> : null}
            {report.improvements ? <Block label="To work on" text={report.improvements} /> : null}
          </div>
          {report.remarks ? <Block label="Note from your teacher" text={report.remarks} highlight /> : null}
        </section>
      ) : (
        <p className="rounded-2xl border border-dashed border-border bg-white p-5 text-sm text-muted">
          The teacher hasn&apos;t filed the report for this class yet.
        </p>
      )}

      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
        <h3 className="text-base font-semibold text-ink">Homework</h3>
        {record.homework.length === 0 ? (
          <p className="text-sm text-muted">No homework from this class.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {record.homework.map((item) => (
              <li key={item.id} className="flex flex-col gap-1 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{item.title}</span>
                  <Badge tone={item.status === "REVIEWED" ? "lime" : "outline"}>{item.status.toLowerCase()}</Badge>
                  {item.dueAt ? (
                    <span className="text-xs text-muted">
                      due {new Date(item.dueAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                  ) : null}
                </div>
                {item.instructions ? <p className="whitespace-pre-wrap text-sm text-muted">{item.instructions}</p> : null}
                {item.feedback ? <p className="text-sm text-ink">Feedback: {item.feedback}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5">
        <h3 className="text-base font-semibold text-ink">Notes and files</h3>
        {record.notes.length === 0 ? (
          <p className="text-sm text-muted">No files shared for this class.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {record.notes.map((note) => (
              <li key={note.id} className="flex items-center gap-3 py-3">
                <FileText className="h-5 w-5 shrink-0 text-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{note.title}</p>
                  <p className="text-xs text-muted">{formatSize(note.fileSize)}</p>
                </div>
                <a
                  href={note.fileUrl}
                  download={note.fileName}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-ink hover:border-ink/40"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden />
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  );
}

function Block({ label, text, highlight }: { label: string; text: string; highlight?: boolean }) {
  return (
    <div className={highlight ? "rounded-xl bg-lime-soft p-3" : "rounded-xl bg-surface p-3"}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-2">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{text}</p>
    </div>
  );
}
