"use client";

import { useMentorData } from "@/lib/data/useMentorData";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SessionTabs } from "@/components/dashboard/SessionTabs";
import { SkeletonSessionList } from "@/components/dashboard/DashboardSkeletons";

export default function MentorSessionsPage() {
  const { data } = useMentorData();

  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Classes" description="All classes with your students, upcoming and past." />
        <SkeletonSessionList count={3} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Classes" description="All classes with your students, upcoming and past." />
      {/* A teacher completes and scores a class by filing its report;
          rescheduling and cancelling belong to the counsellor
          (docs/enhancement-audit-and-plan.md §5.4). */}
      <SessionTabs sessions={data.sessions} viewer="mentor" timezone={data.timezone} />
    </div>
  );
}
