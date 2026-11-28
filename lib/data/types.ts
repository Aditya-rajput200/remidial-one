// Shapes the student/teacher dashboard components render. Every field here is
// backed by a real database record — the localStorage demo layer that used to
// seed messages/resources/progress into these types was removed in the
// Phase 2 de-mock pass (see docs/enhancement-audit-and-plan.md). Messaging now
// has its own real types in lib/messages/dto.ts.

export type SessionStatus = "upcoming" | "completed" | "cancelled";

/** A Booking, flattened for the dashboard (see lib/data/bookingAdapter.ts). */
export type DashboardSession = {
  id: string;
  counterpartId: string;
  counterpartName: string;
  subjectSlug: string;
  subjectName: string;
  classBandName: string;
  date: string; // ISO date string
  durationMinutes: number;
  status: SessionStatus;
  /** The raw booking status, for distinctions SessionStatus folds away (e.g. NO_SHOW -> "missed"). */
  bookingStatus: string;
  notes: string;
  /** What the class will cover — set by the teacher or a counsellor, often after scheduling. */
  plannedTopic: string | null;
  seriesId: string | null;
  /** Whether the teacher has filed the post-class report (which is what completes a class). */
  hasReport: boolean;
  homeworkCount: number;
  mentorRating?: number | null;
  mentorRatingNote?: string | null;
  actualStartedAt?: string | null;
  actualEndedAt?: string | null;
};

export type AvailabilitySlot = {
  day: "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";
  startHour: number; // 24h
  endHour: number;
};

export type StudentProfile = {
  name: string;
  email: string;
  avatarUrl: string | null;
  grade: string;
  subjectsOfInterest: string[];
  learningGoals: string;
  preferredTime: string;
};

export type MentorProfile = {
  name: string;
  email: string;
  avatarUrl: string | null;
  bio: string;
  qualifications: string;
  subjects: { slug: string; name: string }[];
  grades: { slug: string; name: string }[];
  languages: string;
  teachingStyle: string;
};

export type StudentData = {
  profile: StudentProfile;
  sessions: DashboardSession[];
  /** The platform's business timezone — "today" on the overview is decided in it. */
  timezone: string;
};

export type MentorData = {
  profile: MentorProfile;
  sessions: DashboardSession[];
  availability: AvailabilitySlot[];
  timezone: string;
};
