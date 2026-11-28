import { PageHeader } from "@/components/dashboard/PageHeader";
import { ClassCalendar } from "@/components/admin/ClassCalendar";
import { ScheduleClassForm } from "@/components/admin/ScheduleClassForm";
import { requireUser, userHasPermission } from "@/lib/auth/rbac";
import { PLATFORM_TIMEZONE } from "@/lib/time/platform";

/**
 * The internal admin calendar — no external calendar service, as the brief
 * requires. A server component so the permission check happens before any
 * scheduling control renders; the API enforces it again on every write.
 *
 * The platform timezone is passed from the server because PLATFORM_TIMEZONE
 * isn't a NEXT_PUBLIC env var (see lib/time/platform.ts).
 */
export default async function AdminCalendarPage(props: PageProps<"/admin/calendar">) {
  const search = await props.searchParams;
  const studentId = Array.isArray(search.studentId) ? search.studentId[0] : search.studentId;
  const user = await requireUser();
  const canSchedule = await userHasPermission(user, "classes.schedule");
  const canModerate = await userHasPermission(user, "meetings.join_any");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Class calendar"
        description={
          canSchedule
            ? "Every scheduled class. Click one to see its record, move it, or cancel it."
            : "Every scheduled class. You have read-only access — scheduling needs the classes.schedule permission."
        }
      />

      {canSchedule ? <ScheduleClassForm timezone={PLATFORM_TIMEZONE} /> : null}

      <ClassCalendar
        canSchedule={canSchedule}
        canModerate={canModerate}
        timezone={PLATFORM_TIMEZONE}
        initialStudentId={studentId}
      />
    </div>
  );
}
