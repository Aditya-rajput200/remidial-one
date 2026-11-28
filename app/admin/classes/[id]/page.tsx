import { requireUser, userHasPermission } from "@/lib/auth/rbac";
import { PLATFORM_TIMEZONE } from "@/lib/time/platform";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ClassSessionDetails } from "@/components/admin/ClassSessionDetails";

/**
 * One class, for admins: the schedule, who joined and for how long, the
 * teacher's report, and every moderator who entered. Server component so the
 * topic control only renders for someone allowed to use it; the API checks
 * again on every write.
 */
export default async function AdminClassPage(props: PageProps<"/admin/classes/[id]">) {
  const { id } = await props.params;
  const user = await requireUser();
  const canSchedule = await userHasPermission(user, "classes.schedule");
  const canModerate = await userHasPermission(user, "meetings.join_any");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Class details" description="Attendance, time in the room, and the teacher's report." />
      <ClassSessionDetails classId={id} canEditTopic={canSchedule} canModerate={canModerate} timezone={PLATFORM_TIMEZONE} />
    </div>
  );
}
