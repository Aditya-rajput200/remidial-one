/**
 * Builds a student's progress report from real class records
 * (docs/enhancement-audit-and-plan.md Phase 8): the teacher's class reports,
 * the scheduled/completed classes, and homework.
 *
 * Every number here is a count or an average of something a teacher actually
 * recorded. Where there's nothing to average, the field is `null` and the UI
 * says "no data yet" — the brief is explicit that progress must never be a
 * fabricated percentage, so nothing is defaulted, padded or estimated.
 *
 * Pure (no I/O) so it can be unit-tested; lib/progress/report.ts loads the rows.
 */

export type ProgressClassRow = {
  id: string;
  scheduledAt: Date;
  status: string;
  subjectId: string;
  subjectName: string;
  mentorName: string;
  plannedTopic: string | null;
  score: number | null;
  report: {
    attendance: "PRESENT" | "LATE" | "ABSENT";
    topicsCovered: string[];
    understanding: number | null;
    participation: number | null;
    strengths: string | null;
    improvements: string | null;
    remarks: string | null;
    submittedAt: Date;
  } | null;
  homework: { status: "ASSIGNED" | "SUBMITTED" | "REVIEWED"; dueAt: Date | null }[];
};

export type SubjectProgressReport = {
  subjectId: string;
  subjectName: string;
  teacherNames: string[];
  classesUpcoming: number;
  classesCompleted: number;
  classesMissed: number;
  /** Classes that started but whose teacher hasn't filed a report yet. */
  reportsPending: number;
  attendance: { present: number; late: number; absent: number; reported: number };
  averageUnderstanding: number | null;
  averageParticipation: number | null;
  averageScore: number | null;
  /** Unique topics, in the order they were first covered. */
  topicsCovered: string[];
  latest: { strengths: string | null; improvements: string | null; remarks: string | null };
  homework: { assigned: number; submitted: number; reviewed: number; overdue: number };
  recentReports: {
    bookingId: string;
    date: string;
    attendance: "PRESENT" | "LATE" | "ABSENT";
    topicsCovered: string[];
    understanding: number | null;
    remarks: string | null;
  }[];
};

export type ProgressReport = {
  generatedAt: string;
  totals: {
    classesUpcoming: number;
    classesCompleted: number;
    classesMissed: number;
    reportsPending: number;
    present: number;
    late: number;
    absent: number;
    homeworkAssigned: number;
    homeworkDone: number;
    homeworkOverdue: number;
  };
  subjects: SubjectProgressReport[];
};

function average(values: (number | null)[]): number | null {
  const real = values.filter((value): value is number => typeof value === "number");
  if (real.length === 0) return null;
  return Math.round((real.reduce((sum, value) => sum + value, 0) / real.length) * 10) / 10;
}

const RECENT_REPORTS = 5;

export function aggregateProgress(rows: ProgressClassRow[], now: Date = new Date()): ProgressReport {
  // Cancelled and moved classes never happened at that slot; they're not
  // part of anyone's progress.
  const relevant = rows
    .filter((row) => row.status !== "CANCELLED" && row.status !== "RESCHEDULED")
    .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());

  const bySubject = new Map<string, ProgressClassRow[]>();
  for (const row of relevant) {
    const list = bySubject.get(row.subjectId);
    if (list) list.push(row);
    else bySubject.set(row.subjectId, [row]);
  }

  const subjects: SubjectProgressReport[] = [...bySubject.values()].map((list) => {
    const reported = list.filter((row) => row.report);
    const reports = reported.map((row) => row.report!);

    const topicsCovered: string[] = [];
    const seen = new Set<string>();
    for (const report of reports) {
      for (const topic of report.topicsCovered) {
        const key = topic.trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        topicsCovered.push(topic.trim());
      }
    }

    // "Latest" means the most recent report that actually said something —
    // a later report that left strengths blank shouldn't erase an earlier one.
    const newestFirst = [...reports].sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
    const latestOf = (pick: (r: (typeof reports)[number]) => string | null) =>
      newestFirst.map(pick).find((value) => value && value.trim()) ?? null;

    const homework = list.flatMap((row) => row.homework);

    return {
      subjectId: list[0].subjectId,
      subjectName: list[0].subjectName,
      teacherNames: [...new Set(list.map((row) => row.mentorName))],
      classesUpcoming: list.filter(
        (row) => (row.status === "PENDING" || row.status === "CONFIRMED") && row.scheduledAt > now,
      ).length,
      classesCompleted: list.filter((row) => row.status === "COMPLETED").length,
      classesMissed: list.filter((row) => row.status === "NO_SHOW").length,
      reportsPending: list.filter(
        (row) => (row.status === "PENDING" || row.status === "CONFIRMED") && row.scheduledAt <= now && !row.report,
      ).length,
      attendance: {
        present: reports.filter((r) => r.attendance === "PRESENT").length,
        late: reports.filter((r) => r.attendance === "LATE").length,
        absent: reports.filter((r) => r.attendance === "ABSENT").length,
        reported: reports.length,
      },
      averageUnderstanding: average(reports.map((r) => r.understanding)),
      averageParticipation: average(reports.map((r) => r.participation)),
      averageScore: average(reported.map((row) => row.score)),
      topicsCovered,
      latest: {
        strengths: latestOf((r) => r.strengths),
        improvements: latestOf((r) => r.improvements),
        remarks: latestOf((r) => r.remarks),
      },
      homework: {
        assigned: homework.length,
        submitted: homework.filter((item) => item.status === "SUBMITTED").length,
        reviewed: homework.filter((item) => item.status === "REVIEWED").length,
        overdue: homework.filter((item) => item.status === "ASSIGNED" && item.dueAt !== null && item.dueAt < now)
          .length,
      },
      recentReports: [...reported]
        .sort((a, b) => b.scheduledAt.getTime() - a.scheduledAt.getTime())
        .slice(0, RECENT_REPORTS)
        .map((row) => ({
          bookingId: row.id,
          date: row.scheduledAt.toISOString(),
          attendance: row.report!.attendance,
          topicsCovered: row.report!.topicsCovered,
          understanding: row.report!.understanding,
          remarks: row.report!.remarks,
        })),
    };
  });

  subjects.sort((a, b) => a.subjectName.localeCompare(b.subjectName));

  const sum = (pick: (s: SubjectProgressReport) => number) => subjects.reduce((total, s) => total + pick(s), 0);

  return {
    generatedAt: now.toISOString(),
    totals: {
      classesUpcoming: sum((s) => s.classesUpcoming),
      classesCompleted: sum((s) => s.classesCompleted),
      classesMissed: sum((s) => s.classesMissed),
      reportsPending: sum((s) => s.reportsPending),
      present: sum((s) => s.attendance.present),
      late: sum((s) => s.attendance.late),
      absent: sum((s) => s.attendance.absent),
      homeworkAssigned: sum((s) => s.homework.assigned),
      homeworkDone: sum((s) => s.homework.submitted + s.homework.reviewed),
      homeworkOverdue: sum((s) => s.homework.overdue),
    },
    subjects,
  };
}
