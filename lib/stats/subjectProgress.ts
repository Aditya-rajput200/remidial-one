import type { DashboardSession } from "@/lib/data/types";

export type SubjectProgress = {
  subjectSlug: string;
  subjectName: string;
  classesCompleted: number;
  classesUpcoming: number;
  /** Average of the teacher's scores for completed classes, or null if none are scored. */
  averageScore: number | null;
  /** ISO date of the most recent completed class, or null. */
  lastClassAt: string | null;
};

/**
 * Per-subject progress derived from real Booking rows — the replacement for
 * the fabricated `progress` array the retired localStorage demo layer used to
 * supply (docs/enhancement-audit-and-plan.md §4).
 *
 * Deliberately reports counts, not a completion percentage: nothing in the
 * data says how many classes a subject is "supposed" to take until packages
 * land in Phase 4, and inventing a denominator would be a fabricated
 * progress bar of exactly the kind this pass removes.
 */
export function computeSubjectProgress(sessions: DashboardSession[]): SubjectProgress[] {
  const bySlug = new Map<
    string,
    { subjectName: string; completed: number; upcoming: number; scores: number[]; lastClassAt: string | null }
  >();

  for (const session of sessions) {
    const entry = bySlug.get(session.subjectSlug) ?? {
      subjectName: session.subjectName,
      completed: 0,
      upcoming: 0,
      scores: [],
      lastClassAt: null,
    };

    if (session.status === "completed") {
      entry.completed += 1;
      if (typeof session.mentorRating === "number") entry.scores.push(session.mentorRating);
      if (!entry.lastClassAt || session.date > entry.lastClassAt) entry.lastClassAt = session.date;
    } else if (session.status === "upcoming") {
      entry.upcoming += 1;
    }

    bySlug.set(session.subjectSlug, entry);
  }

  return [...bySlug.entries()]
    .map(([subjectSlug, entry]) => ({
      subjectSlug,
      subjectName: entry.subjectName,
      classesCompleted: entry.completed,
      classesUpcoming: entry.upcoming,
      averageScore:
        entry.scores.length > 0
          ? Math.round((entry.scores.reduce((sum, score) => sum + score, 0) / entry.scores.length) * 10) / 10
          : null,
      lastClassAt: entry.lastClassAt,
    }))
    .sort((a, b) => b.classesCompleted - a.classesCompleted || a.subjectName.localeCompare(b.subjectName));
}
