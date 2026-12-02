/**
 * Evidence-grounded recommendations (§B5, brief §12). Pure: takes the
 * student's topic mastery rows and returns what to do next, each item with
 * the reason it was suggested. No recommendation is ever invented without
 * evidence — a subject with none gets "take a diagnostic", nothing else.
 */

export type TopicRow = {
  topicId: string;
  topicName: string;
  chapterName: string;
  subjectId: string;
  subjectName: string;
  level: number;
  score: number;
  evidenceCount: number;
  nextReviewAt: number | null;
  lastEvidenceAt: number | null;
};

export type Recommendation = {
  kind: "REVISION" | "REMEDIAL" | "PRACTICE" | "DIAGNOSTIC";
  subjectId: string;
  subjectName: string;
  topicIds: string[];
  title: string;
  reason: string;
  /** Suggested minutes, for "how much time should I spend". */
  minutes: number;
};

export function isWeak(t: TopicRow): boolean {
  return t.evidenceCount >= 3 && (t.level <= 1 || t.score < 0.5);
}

export function buildRecommendations(
  rows: TopicRow[],
  subjects: { subjectId: string; subjectName: string; syllabusReady: boolean }[],
  nowMs: number,
  limit = 6,
): Recommendation[] {
  const out: Recommendation[] = [];
  for (const subject of subjects.filter((s) => s.syllabusReady)) {
    const mine = rows.filter((r) => r.subjectId === subject.subjectId);
    if (!mine.length) {
      out.push({
        kind: "DIAGNOSTIC",
        subjectId: subject.subjectId,
        subjectName: subject.subjectName,
        topicIds: [],
        title: `Find your starting point in ${subject.subjectName}`,
        reason: "We don't have any results for this subject yet — a short check-up shows what to practise first.",
        minutes: 20,
      });
      continue;
    }
    const due = mine.filter((r) => r.nextReviewAt !== null && r.nextReviewAt <= nowMs).sort((a, b) => (a.nextReviewAt ?? 0) - (b.nextReviewAt ?? 0));
    if (due.length) {
      out.push({
        kind: "REVISION",
        subjectId: subject.subjectId,
        subjectName: subject.subjectName,
        topicIds: due.slice(0, 5).map((r) => r.topicId),
        title: `Quick revision: ${due.slice(0, 2).map((r) => r.topicName).join(", ")}${due.length > 2 ? ` +${due.length - 2}` : ""}`,
        reason: `${due.length} topic${due.length === 1 ? " is" : "s are"} due for a memory check so ${due.length === 1 ? "it stays" : "they stay"} fresh.`,
        minutes: Math.min(20, 5 + due.length * 3),
      });
    }
    const weak = mine.filter(isWeak).sort((a, b) => a.score - b.score);
    if (weak.length) {
      out.push({
        kind: "REMEDIAL",
        subjectId: subject.subjectId,
        subjectName: subject.subjectName,
        topicIds: weak.slice(0, 3).map((r) => r.topicId),
        title: `Strengthen ${weak[0].topicName}${weak.length > 1 ? ` and ${weak.length - 1} more` : ""}`,
        reason: `Recent answers in ${weak[0].topicName} were ${Math.round(weak[0].score * 100)}% right — we'll start a little easier and build up.`,
        minutes: 15,
      });
    }
    const growing = mine.filter((r) => !isWeak(r) && r.level >= 2 && r.level <= 3).sort((a, b) => b.score - a.score);
    if (growing.length && out.filter((o) => o.subjectId === subject.subjectId).length < 2) {
      out.push({
        kind: "PRACTICE",
        subjectId: subject.subjectId,
        subjectName: subject.subjectName,
        topicIds: [growing[0].topicId],
        title: `Level up in ${growing[0].topicName}`,
        reason: `You're at ${growing[0].level === 2 ? "Conceptual" : "Application"} level — a few harder questions on another day move you up.`,
        minutes: 10,
      });
    }
  }
  const order: Record<Recommendation["kind"], number> = { REVISION: 0, REMEDIAL: 1, DIAGNOSTIC: 2, PRACTICE: 3 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]).slice(0, limit);
}
