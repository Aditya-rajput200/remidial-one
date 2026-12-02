"use client";

import { PageHeader } from "@/components/dashboard/PageHeader";
import { BlogEditor } from "@/components/admin/BlogEditor";
import { useWriterStudio } from "@/components/writer/WriterStudioContext";

export default function WriterNewPostPage() {
  const { trusted } = useWriterStudio();
  return (
    <div>
      <PageHeader
        title="New post"
        description="Drafts autosave. When it's ready (300+ words), submit it for review — an editor will publish it under your name."
      />
      <BlogEditor mode="writer" trustedWriter={trusted} />
    </div>
  );
}
