"use client";

import { use } from "react";
import { FileText } from "lucide-react";
import { invalidateApi, useApi } from "@/lib/client/apiCache";
import type { ClassRecord } from "@/lib/classes/reports";
import { useMentorData } from "@/lib/data/useMentorData";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ClassReportForm } from "@/components/dashboard/ClassReportForm";
import { ClassRecordView } from "@/components/dashboard/ClassRecordView";
import { ClassNotesShareCard } from "@/components/dashboard/ClassNotesShareCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";

/**
 * The teacher's post-class report. Filing it completes the class; the
 * student's progress report is built from it.
 */
export default function MentorClassReportPage(props: PageProps<"/mentor/classes/[id]/report">) {
  const { id } = use(props.params);
  const key = `/api/classes/${id}/report`;
  const { data, error } = useApi<ClassRecord>(key);
  const { refetchSessions } = useMentorData();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Class report"
        description="Record attendance, what you covered, how the student did, and any homework or notes."
      />
      {data && data.viewerRole === "teacher" && data.booking.status !== "CANCELLED" ? (
        <ClassNotesShareCard bookingId={data.booking.id} studentName={data.booking.studentName} />
      ) : null}
      {error ? (
        <EmptyState icon={FileText} title="Class not found" description="You can only report on your own classes." />
      ) : !data ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : data.canEdit ? (
        <ClassReportForm
          record={data}
          timezone={data.timezone}
          onSaved={() => {
            invalidateApi(key);
            void refetchSessions();
          }}
        />
      ) : (
        <ClassRecordView record={data} timezone={data.timezone} />
      )}
    </div>
  );
}
