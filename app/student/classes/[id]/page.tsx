"use client";

import { use } from "react";
import { useApi } from "@/lib/client/apiCache";
import type { ClassRecord } from "@/lib/classes/reports";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ClassRecordView } from "@/components/dashboard/ClassRecordView";
import { ClassFeedbackForm } from "@/components/dashboard/ClassFeedbackForm";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { FileText } from "lucide-react";

/** One class's report, homework and notes, as the student sees them. */
export default function StudentClassPage(props: PageProps<"/student/classes/[id]">) {
  const { id } = use(props.params);
  const { data, error } = useApi<ClassRecord>(`/api/classes/${id}/report`);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Class report" description="What was covered, how it went, and what to do next." />
      {error ? (
        <EmptyState icon={FileText} title="Class not found" description="This class may have been moved or doesn't exist." />
      ) : data ? (
        <>
          <ClassRecordView record={data} timezone={data.timezone} />
          <ClassFeedbackForm bookingId={id} />
        </>
      ) : (
        <Skeleton className="h-96 w-full rounded-2xl" />
      )}
    </div>
  );
}
