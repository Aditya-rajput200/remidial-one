/** Client shape of GET /api/learning/[studentRef] (lib/mastery/summary.ts). */

export type LearningTopic = {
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

export type LearningRecommendation = {
  kind: "REVISION" | "REMEDIAL" | "PRACTICE" | "DIAGNOSTIC";
  subjectId: string;
  subjectName: string;
  topicIds: string[];
  title: string;
  reason: string;
  minutes: number;
};

export type LearningSummary = {
  viewer: "SELF" | "PARENT" | "MENTOR" | "STAFF";
  hasProfile: boolean;
  stage: "FOUNDATION" | "CONCEPTUAL" | "EXCELLENCE" | null;
  classLevel: number | null;
  subjects: { subjectId: string; subjectName: string; syllabusReady: boolean; topicsAssessed: number; averageLevel: number | null }[];
  topics: LearningTopic[];
  strengths: LearningTopic[];
  needsSupport: LearningTopic[];
  revisionDue: LearningTopic[];
  recommendations: LearningRecommendation[];
  progress: { xp: number; streak: number; activeDaysLast14: number; badges: { code: string; awardedAt: string }[] };
  continueAttempt: { attemptId: string; title: string } | null;
  recent: {
    attemptId: string;
    assessmentId: string;
    title: string;
    kind: string;
    selfGenerated: boolean;
    submittedAt: string | null;
    percentage: number | null;
  }[];
};

export const MASTERY_NAMES = ["", "Foundation", "Conceptual", "Application", "Advanced", "Mastery"];
