"use client";

import Link from "next/link";
import { LineChart } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import type { ProgressReport } from "@/lib/progress/aggregate";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Badge } from "@/components/ui/Badge";

type ReportResponse = {
  report: ProgressReport & { student: { id: string; name: string }; scope: "full" | "teacher" };
};

const ATTENDANCE_LABEL = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent" } as const;

/**
 * The progress report, built only from what teachers recorded in their class
 * reports and homework (lib/progress/aggregate.ts). Nothing is estimated:
 * where there's nothing to average, it says so.
 *
 * `studentId` omitted = the signed-in student's own report.
 */
export function ProgressReportView({
  studentId,
  classLinkBase,
}: {
  studentId?: string;
  /** Where a recent report links to, e.g. "/student/classes" or "/mentor/classes". */
  classLinkBase?: string;
}) {
  const url = studentId ? `/api/progress?studentId=${encodeURIComponent(studentId)}` : "/api/progress";
  const { data, error } = useApi<ReportResponse>(url);

  if (error) {
    return (
      <p role="alert" className="text-sm font-medium text-error">
        {error}
      </p>
    );
  }
  if (!data) return <Skeleton className="h-64 w-full rounded-2xl" />;

  const { report } = data;
  const reportedClasses = report.totals.present + report.totals.late + report.totals.absent;

  if (report.subjects.length === 0) {
    return (
      <EmptyState
        icon={LineChart}
        title="No progress to report yet"
        description="The progress report is built from the teacher's report after each class. It fills in as classes happen."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {report.scope === "teacher" ? (
        <p className="text-xs text-muted">Showing only the subjects you teach this student.</p>
      ) : null}

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Classes completed" value={report.totals.classesCompleted} />
        <Fact
          label="Attendance"
          value={reportedClasses > 0 ? `${report.totals.present + report.totals.late}/${reportedClasses}` : "—"}
          hint={
            reportedClasses > 0
              ? `${report.totals.late} late · ${report.totals.absent} absent`
              : "No reports filed yet"
          }
        />
        <Fact
          label="Homework done"
          value={report.totals.homeworkAssigned > 0 ? `${report.totals.homeworkDone}/${report.totals.homeworkAssigned}` : "—"}
          hint={report.totals.homeworkOverdue > 0 ? `${report.totals.homeworkOverdue} overdue` : undefined}
        />
        <Fact label="Upcoming classes" value={report.totals.classesUpcoming} />
      </dl>

      {report.subjects.map((subject) => (
        <section key={subject.subjectId} className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold text-ink">{subject.subjectName}</h3>
            <p className="text-xs text-muted">{subject.teacherNames.join(", ")}</p>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Mini label="Completed" value={subject.classesCompleted} />
            <Mini label="Missed" value={subject.classesMissed} />
            <Mini
              label="Understanding"
              value={subject.averageUnderstanding === null ? "—" : `${subject.averageUnderstanding}/5`}
            />
            <Mini label="Avg score" value={subject.averageScore === null ? "—" : `${subject.averageScore}/10`} />
          </dl>

          {subject.reportsPending > 0 ? (
            <p className="text-xs text-muted">
              {subject.reportsPending} class{subject.reportsPending === 1 ? "" : "es"} still waiting for the teacher&apos;s
              report.
            </p>
          ) : null}

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-2">Topics covered</p>
            {subject.topicsCovered.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {subject.topicsCovered.map((topic) => (
                  <Badge key={topic} tone="outline" className="normal-case">
                    {topic}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-sm text-muted">None recorded yet.</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Note label="Strengths" text={subject.latest.strengths} />
            <Note label="Areas to improve" text={subject.latest.improvements} />
          </div>
          {subject.latest.remarks ? <Note label="Latest teacher note" text={subject.latest.remarks} /> : null}

          <div className="text-xs text-muted">
            Homework: {subject.homework.assigned} set · {subject.homework.submitted} handed in ·{" "}
            {subject.homework.reviewed} reviewed
            {subject.homework.overdue > 0 ? ` · ${subject.homework.overdue} overdue` : ""}
          </div>

          {subject.recentReports.length > 0 ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-2">Recent classes</p>
              <ul className="mt-2 flex flex-col divide-y divide-border">
                {subject.recentReports.map((entry) => {
                  const body = (
                    <>
                      <span className="text-sm text-ink">
                        {new Date(entry.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                        <span className="ml-2 text-xs text-muted">{ATTENDANCE_LABEL[entry.attendance]}</span>
                      </span>
                      <span className="truncate text-xs text-muted">
                        {entry.topicsCovered.join(", ") || entry.remarks || "—"}
                      </span>
                    </>
                  );
                  return (
                    <li key={entry.bookingId} className="py-2">
                      {classLinkBase ? (
                        <Link
                          href={`${classLinkBase}/${entry.bookingId}${classLinkBase.startsWith("/mentor") ? "/report" : ""}`}
                          className="flex flex-col gap-0.5 hover:opacity-80"
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className="flex flex-col gap-0.5">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}

function Fact({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-4">
      <dt className="text-xs uppercase tracking-wide text-muted-2">{label}</dt>
      <dd className="mt-1 text-xl font-semibold text-ink">{value}</dd>
      {hint ? <dd className="text-xs text-muted">{hint}</dd> : null}
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  );
}

function Note({ label, text }: { label: string; text: string | null }) {
  return (
    <div className="rounded-xl bg-surface p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-2">{label}</p>
      <p className="mt-1 text-sm text-ink">{text || <span className="text-muted">Nothing noted yet.</span>}</p>
    </div>
  );
}
