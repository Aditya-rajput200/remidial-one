"use client";

import { QueriesView } from "@/components/dashboard/QueriesView";
import { useParentChildren } from "@/components/dashboard/ParentChildPicker";

export default function ParentQueriesPage() {
  const { children } = useParentChildren();
  return <QueriesView kids={children?.map((c) => ({ id: c.id, name: c.name }))} />;
}
