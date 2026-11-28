"use client";

import { useStudentData } from "@/lib/data/useStudentData";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Timetable } from "@/components/dashboard/Timetable";
import { SkeletonSessionList } from "@/components/dashboard/DashboardSkeletons";

export default function StudentTimetablePage() {
  const { data } = useStudentData();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Timetable"
        description="Every class your counsellor has scheduled, with its subject and topic. Join buttons unlock 15 minutes before each class."
      />
      {data ? (
        <Timetable sessions={data.sessions} viewer="student" timezone={data.timezone} />
      ) : (
        <SkeletonSessionList count={3} />
      )}
    </div>
  );
}
