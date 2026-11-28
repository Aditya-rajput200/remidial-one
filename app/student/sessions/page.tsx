"use client";

import { useStudentData } from "@/lib/data/useStudentData";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SessionTabs } from "@/components/dashboard/SessionTabs";
import { Button } from "@/components/ui/Button";
import { SkeletonSessionList } from "@/components/dashboard/DashboardSkeletons";

// Read-only by design: no reschedule or cancel handlers are passed, so
// SessionTabs renders neither control. Schedule changes go through the
// counsellor (docs/enhancement-audit-and-plan.md §5.4).
export default function StudentSessionsPage() {
  const { data } = useStudentData();

  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Classes" description="All your 1-to-1 classes, upcoming and past." />
        <SkeletonSessionList count={3} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Classes"
        description="All your 1-to-1 classes, upcoming and past. Your advisor schedules these for you."
      />
      <SessionTabs
        sessions={data.sessions}
        viewer="student"
        timezone={data.timezone}
        emptyAction={
          <Button href="/student/messages" variant="primary-black">
            Message your teacher
          </Button>
        }
      />
    </div>
  );
}
