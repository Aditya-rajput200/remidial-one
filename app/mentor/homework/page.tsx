import { PageHeader } from "@/components/dashboard/PageHeader";
import { HomeworkList } from "@/components/dashboard/HomeworkList";

export default function MentorHomeworkPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Homework"
        description="Homework you've set in your class reports. Review it once students hand it in."
      />
      <HomeworkList viewer="mentor" />
    </div>
  );
}
