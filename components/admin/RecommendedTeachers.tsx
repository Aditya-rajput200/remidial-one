"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { TeacherMatchList, type TeacherMatch } from "@/components/admin/TeacherMatchList";
import { SkeletonList } from "@/components/dashboard/DashboardSkeletons";

/**
 * Ranked teachers for one enrolled subject (its class + preferred slots), in
 * the assign/change-teacher panel. Picking one fills the teacher select; the
 * counsellor still saves explicitly.
 */
export function RecommendedTeachers({
  subjectId,
  gradeLabel,
  preferredSlots,
  selectedMentorId,
  onPick,
}: {
  subjectId: string;
  gradeLabel: string | null;
  preferredSlots: string[];
  selectedMentorId: string;
  onPick: (mentorId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const p = new URLSearchParams({ subjectId, durationMinutes: "60" });
  if (gradeLabel) p.set("classLabel", gradeLabel);
  for (const s of preferredSlots) p.append("slot", s);
  const { data } = useApi<{ teachers: TeacherMatch[] }>(open ? `/api/matching/teachers?${p.toString()}` : null);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-ink underline-offset-4 hover:underline"
      >
        <Sparkles className="h-4 w-4 text-lime" aria-hidden /> Show recommended teachers
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted">
        Ranked by subject, class and {preferredSlots.length ? "the student's preferred slots" : "workload (add preferred slots to rank by timing)"}, using real calendars.
      </p>
      {!data ? (
        <SkeletonList rows={2} />
      ) : (
        <TeacherMatchList
          teachers={data.teachers}
          selectedMentorId={selectedMentorId}
          onPick={(mentorId) => onPick(mentorId)}
          pickLabel="Choose"
        />
      )}
    </div>
  );
}
