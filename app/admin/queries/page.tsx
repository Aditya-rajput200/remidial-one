"use client";

import { PageHeader } from "@/components/dashboard/PageHeader";
import { QueryQueue } from "@/components/admin/QueryQueue";

export default function AdminQueriesPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Student queries"
        description="Doubts, extra classes, timing and teacher changes, test help and payment questions from students and parents."
      />
      <QueryQueue />
    </div>
  );
}
