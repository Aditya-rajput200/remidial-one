"use client";

import { use } from "react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StudentOnboardingWizard, type OnboardingPrefill } from "@/components/admin/StudentOnboardingWizard";

/**
 * Counsellor-led student onboarding. Reached from Students → New student, or
 * from an inquiry's "Convert to student" action, which passes the known
 * details as query params and the inquiry id so it can be closed on success.
 */
export default function NewStudentPage(props: PageProps<"/admin/students/new">) {
  const search = use(props.searchParams);

  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const all = (value: string | string[] | undefined) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

  const prefill: OnboardingPrefill = {
    name: first(search.name),
    email: first(search.email),
    phone: first(search.phone),
    grade: first(search.grade),
    learningGoals: first(search.goals),
    preferredTime: first(search.preferredTime),
    parentName: first(search.parentName),
    parentEmail: first(search.parentEmail),
    counsellingRequestId: first(search.counsellingRequestId),
    whatsapp: first(search.whatsapp),
    board: first(search.board),
    school: first(search.school),
    city: first(search.city),
    subjectNames: all(search.subject),
    slots: all(search.slot),
    demoMentorId: first(search.demoMentorId),
    demoSubjectId: first(search.demoSubjectId),
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Onboard a student"
        description="Create the profile, set the subjects, assign a teacher per subject, and link the parent."
      />
      <StudentOnboardingWizard prefill={prefill} />
    </div>
  );
}
