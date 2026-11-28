import { PageHeader } from "@/components/dashboard/PageHeader";
import { NotesPanel } from "@/components/dashboard/NotesPanel";
import { ClassNotesPanel } from "@/components/dashboard/ClassNotesPanel";

// Both panels read real records: NotesPanel the files a teacher shared on a
// booking (app/api/notes), ClassNotesPanel the AI class summaries
// (app/api/class-notes). The "Other Materials" list that used to sit below
// them was localStorage demo data and is gone.
export default function StudentResourcesPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Resources" description="Notes and materials your teachers shared with you." />
      <NotesPanel />
      <ClassNotesPanel />
    </div>
  );
}
