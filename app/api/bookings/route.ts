import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole, requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { PLATFORM_TIMEZONE } from "@/lib/time/platform";

const bookingInclude = {
  subject: { select: { slug: true, name: true } },
  mentor: { select: { id: true, user: { select: { name: true } } } },
  student: { select: { id: true, user: { select: { name: true } } } },
  report: { select: { id: true } },
  _count: { select: { homework: true } },
} as const;

function toDto(booking: {
  id: string;
  scheduledAt: Date;
  durationMinutes: number;
  status: string;
  gradeLabel: string | null;
  studentNotes: string | null;
  mentorRating: number | null;
  mentorRatingNote: string | null;
  actualStartedAt: Date | null;
  actualEndedAt: Date | null;
  plannedTopic: string | null;
  seriesId: string | null;
  subject: { slug: string; name: string };
  mentor: { id: string; user: { name: string } };
  student: { id: string; user: { name: string } };
  report: { id: string } | null;
  _count: { homework: number };
}) {
  return {
    id: booking.id,
    scheduledAt: booking.scheduledAt,
    durationMinutes: booking.durationMinutes,
    status: booking.status,
    gradeLabel: booking.gradeLabel,
    studentNotes: booking.studentNotes,
    mentorRating: booking.mentorRating,
    mentorRatingNote: booking.mentorRatingNote,
    actualStartedAt: booking.actualStartedAt,
    actualEndedAt: booking.actualEndedAt,
    plannedTopic: booking.plannedTopic,
    seriesId: booking.seriesId,
    hasReport: Boolean(booking.report),
    homeworkCount: booking._count.homework,
    subject: booking.subject,
    mentorId: booking.mentor.id,
    mentorName: booking.mentor.user.name,
    studentId: booking.student.id,
    studentName: booking.student.user.name,
  };
}

// A RESCHEDULED row is history — its replacement is the real class. Returning
// it would show a moved class twice (the dashboards map unknown statuses to
// "upcoming"), so it's excluded at the source.
const notSuperseded = { status: { not: "RESCHEDULED" as const } };

export async function GET() {
  try {
    const user = await requireUser();

    // Filter through the profile relation (StudentProfile/MentorProfile.userId
    // is unique) — one DB round trip instead of "find profile, then bookings".
    // The platform timezone rides along because the dashboards decide "today"
    // on the business clock and can't read the non-public env var themselves
    // (see lib/time/platform.ts).
    if (user.role === "STUDENT") {
      const bookings = await prisma.booking.findMany({
        where: { student: { userId: user.id }, ...notSuperseded },
        include: bookingInclude,
        orderBy: { scheduledAt: "desc" },
      });
      return NextResponse.json({ bookings: bookings.map(toDto), timezone: PLATFORM_TIMEZONE });
    }

    if (user.role === "MENTOR") {
      const bookings = await prisma.booking.findMany({
        where: { mentor: { userId: user.id }, ...notSuperseded },
        include: bookingInclude,
        orderBy: { scheduledAt: "desc" },
      });
      return NextResponse.json({ bookings: bookings.map(toDto), timezone: PLATFORM_TIMEZONE });
    }

    return NextResponse.json({ error: "Only students and mentors have bookings" }, { status: 403 });
  } catch (error) {
    return errorResponse(error);
  }
}

// Student self-serve booking is disabled under the counselor-gated
// assignment model (see app/(marketing)/become-a-mentor + admin teacher
// assignment). Classes will be scheduled by an advisor/admin against a
// StudentSubjectRequirement in the Class Scheduling module; this route now
// only rejects direct student bookings. Kept (not deleted) so the Scheduling
// module can re-home the availability/overlap logic that used to live here.
export async function POST() {
  try {
    await requireRole("STUDENT");
    return NextResponse.json(
      { error: "Booking a mentor directly isn't available. An advisor will schedule your classes for you." },
      { status: 403 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
