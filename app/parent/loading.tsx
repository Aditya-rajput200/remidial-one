import { PageSkeleton } from "@/components/dashboard/DashboardShellSkeleton";

// Rendered inside the (already mounted) dashboard shell, so switching pages
// keeps the sidebar/top bar and only the content area shows a placeholder.
export default function Loading() {
  return <PageSkeleton />;
}
