import { PageHeader } from "@/components/dashboard/PageHeader";
import { NotesPanel } from "@/components/dashboard/NotesPanel";
import { ClassNotesPanel } from "@/components/dashboard/ClassNotesPanel";

// Upload and sharing happen inside NotesPanel against a real Booking
// (app/api/notes), so a shared file always belongs to a specific class and
// only that class's student can download it. The free-text "Other Materials"
// list that used to live here only ever wrote to localStorage.
export default function MentorResourcesPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Resources" description="Notes and materials you've shared with your students." />
      <NotesPanel />
      <ClassNotesPanel />
    </div>
  );
}
