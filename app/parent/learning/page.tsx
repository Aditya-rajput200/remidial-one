"use client";

import { PageHeader } from "@/components/dashboard/PageHeader";
import { ParentChildPicker, useParentChildren } from "@/components/dashboard/ParentChildPicker";
import { LearningPanel } from "@/components/learning/LearningPanel";

// Read-only view of each approved child's syllabus progress. Access is
// re-checked server-side per request (lib/learning/access.ts: APPROVED link).
export default function ParentLearningPage() {
  const { children, selectedId, choose } = useParentChildren();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Learning" description="What your child is learning, what's going well, where they need support, and what to practise next." />
      <ParentChildPicker childList={children} selectedId={selectedId} onChoose={choose} />
      {selectedId ? <LearningPanel key={selectedId} studentId={selectedId} /> : null}
    </div>
  );
}
