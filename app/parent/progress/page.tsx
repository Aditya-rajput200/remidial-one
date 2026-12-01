"use client";

import { PageHeader } from "@/components/dashboard/PageHeader";
import { ProgressReportView } from "@/components/dashboard/ProgressReportView";
import { ParentChildPicker, useParentChildren } from "@/components/dashboard/ParentChildPicker";

// The same progress report teachers and admins see, scoped by /api/progress
// to an approved parent's own child (lib/progress/report.ts).
export default function ParentProgressPage() {
  const { children, selectedId, choose } = useParentChildren();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Progress" description="Per subject: attendance, topics covered, teacher remarks and homework." />
      <ParentChildPicker childList={children} selectedId={selectedId} onChoose={choose} />
      {selectedId ? <ProgressReportView key={selectedId} studentId={selectedId} /> : null}
    </div>
  );
}
