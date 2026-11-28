import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { listCalendarClasses } from "@/lib/classes/scheduling";
import { calendarQuerySchema } from "@/lib/validation/classes";
import { PLATFORM_TIMEZONE, timeZoneLabel } from "@/lib/time/platform";

/**
 * Every class in a window, for the internal admin calendar. `bookings.read`
 * rather than `classes.schedule`, so a read-only role (finance, support) can
 * see the timetable without being able to change it.
 *
 * Rescheduled rows are excluded unless explicitly asked for — the replacement
 * is the real class, so including both would double-render the same lesson.
 */
export async function GET(request: NextRequest) {
  try {
    await requirePermission("bookings.read");

    const { searchParams } = request.nextUrl;
    const filters = calendarQuerySchema.parse({
      from: searchParams.get("from"),
      to: searchParams.get("to"),
      studentId: searchParams.get("studentId") ?? undefined,
      mentorId: searchParams.get("mentorId") ?? undefined,
      subjectId: searchParams.get("subjectId") ?? undefined,
      status: searchParams.get("status") ?? undefined,
    });

    if (filters.to <= filters.from) {
      return NextResponse.json({ error: "`to` must be after `from`." }, { status: 400 });
    }
    // A month view is ~31 days; this keeps a hand-edited URL from asking for
    // years of rows (the query is additionally capped at 1000).
    const days = (filters.to.getTime() - filters.from.getTime()) / 86_400_000;
    if (days > 400) {
      return NextResponse.json({ error: "Ask for at most 400 days at a time." }, { status: 400 });
    }

    const classes = await listCalendarClasses(filters);

    return NextResponse.json({
      classes,
      timezone: PLATFORM_TIMEZONE,
      timezoneLabel: timeZoneLabel(),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
