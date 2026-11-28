import { PageHeader } from "@/components/dashboard/PageHeader";
import { HomeworkList } from "@/components/dashboard/HomeworkList";

export default function StudentHomeworkPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Homework" description="What your teachers set after each class. Mark it done when you've finished." />
      <HomeworkList viewer="student" />
    </div>
  );
}
