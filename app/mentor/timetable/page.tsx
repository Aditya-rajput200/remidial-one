"use client";

import { useMentorData } from "@/lib/data/useMentorData";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Timetable } from "@/components/dashboard/Timetable";
import { SkeletonSessionList } from "@/components/dashboard/DashboardSkeletons";

export default function MentorTimetablePage() {
  const { data, refetchSessions } = useMentorData();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Timetable"
        description="Your classes, day by day. Plan each class's topic here — students see it on their timetable."
      />
      {data ? (
        <Timetable
          sessions={data.sessions}
          viewer="mentor"
          timezone={data.timezone}
          onTopicSaved={() => void refetchSessions()}
        />
      ) : (
        <SkeletonSessionList count={3} />
      )}
    </div>
  );
}
