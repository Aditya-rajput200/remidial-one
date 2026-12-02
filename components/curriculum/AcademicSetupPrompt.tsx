"use client";

import { GraduationCap } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { Button } from "@/components/ui/Button";
import { classLabel } from "@/lib/curriculum/stage";

type ProfileResponse = {
  profile: { classLevel: number; board: { name: string }; academicYear: { label: string } } | null;
  scope: { subjects: { subjectId: string; subjectName: string; syllabusId: string | null }[] };
};

/**
 * Dashboard card: asks a student without an academic profile to set one up,
 * or summarises the one they have. Renders nothing while loading or if the
 * curriculum isn't deployed yet (the API answers 503), so it never blocks the
 * rest of the dashboard.
 */
export function AcademicSetupPrompt() {
  const { data } = useApi<ProfileResponse>("/api/academic-profile/me");
  if (!data) return null;

  if (!data.profile) {
    return (
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-lime-soft/40 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <GraduationCap className="mt-0.5 h-6 w-6 shrink-0 text-ink" aria-hidden />
          <div>
            <p className="font-semibold text-ink">Tell us your class and board</p>
            <p className="text-sm text-muted">
              It takes a minute, and it means your practice and tests follow your own syllabus. A parent can help.
            </p>
          </div>
        </div>
        <Button href="/student/onboarding/academic" size="sm">Set up my learning</Button>
      </div>
    );
  }

  const { profile, scope } = data;
  const pending = scope.subjects.filter((s) => !s.syllabusId).length;
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted">
        <span className="font-medium text-ink">{classLabel(profile.classLevel)} · {profile.board.name}</span> · {profile.academicYear.label} ·{" "}
        {scope.subjects.length} subject{scope.subjects.length === 1 ? "" : "s"}
        {pending ? ` (${pending} syllabus coming soon)` : ""}
      </p>
      <Button href="/student/onboarding/academic" size="sm" variant="ghost">Edit</Button>
    </div>
  );
}
