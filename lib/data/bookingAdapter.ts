import type { DashboardSession, SessionStatus } from "@/lib/data/types";

export type BookingDto = {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW" | "RESCHEDULED";
  gradeLabel: string | null;
  studentNotes: string | null;
  mentorRating: number | null;
  mentorRatingNote: string | null;
  actualStartedAt: string | null;
  actualEndedAt: string | null;
  plannedTopic: string | null;
  seriesId: string | null;
  hasReport: boolean;
  homeworkCount: number;
  subject: { slug: string; name: string };
  mentorId: string;
  mentorName: string;
  studentId: string;
  studentName: string;
};

function toSessionStatus(status: BookingDto["status"]): SessionStatus {
  // NO_SHOW is a class that happened at its slot and was recorded as missed:
  // it belongs with the past classes, labelled "missed" by the card — not in
  // "cancelled", which means it never ran.
  if (status === "COMPLETED" || status === "NO_SHOW") return "completed";
  if (status === "CANCELLED" || status === "RESCHEDULED") return "cancelled";
  return "upcoming";
}

/** Adapts a real Booking into the DashboardSession shape SessionCard/SessionTabs expect. */
export function bookingToSession(booking: BookingDto, viewer: "student" | "mentor"): DashboardSession {
  const isStudentViewer = viewer === "student";
  return {
    id: booking.id,
    counterpartId: isStudentViewer ? booking.mentorId : booking.studentId,
    counterpartName: isStudentViewer ? booking.mentorName : booking.studentName,
    subjectSlug: booking.subject.slug,
    subjectName: booking.subject.name,
    classBandName: booking.gradeLabel ?? "",
    date: booking.scheduledAt,
    durationMinutes: booking.durationMinutes,
    status: toSessionStatus(booking.status),
    bookingStatus: booking.status,
    notes: booking.studentNotes ?? "",
    plannedTopic: booking.plannedTopic,
    seriesId: booking.seriesId,
    hasReport: booking.hasReport,
    homeworkCount: booking.homeworkCount,
    mentorRating: booking.mentorRating,
    mentorRatingNote: booking.mentorRatingNote,
    actualStartedAt: booking.actualStartedAt,
    actualEndedAt: booking.actualEndedAt,
  };
}

export async function fetchBookings(): Promise<BookingDto[]> {
  return (await fetchSchedule()).bookings;
}

/** Classes plus the platform timezone the dashboards decide "today" in. */
export async function fetchSchedule(): Promise<{ bookings: BookingDto[]; timezone: string }> {
  const response = await fetch("/api/bookings");
  if (!response.ok) return { bookings: [], timezone: "Asia/Kolkata" };
  const body = await response.json();
  return { bookings: body.bookings as BookingDto[], timezone: (body.timezone as string) ?? "Asia/Kolkata" };
}

// Rescheduling and cancelling a class are counsellor/admin actions, and a
// teacher completes a class by filing its report (app/api/classes/[id]/report)
// — so the only participant write left here is the student's own note.

export async function updateBookingNotes(id: string, notes: string): Promise<boolean> {
  const response = await fetch(`/api/bookings/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "notes", notes }),
  });
  return response.ok;
}
