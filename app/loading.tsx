import { FullScreenLoader } from "@/components/dashboard/DashboardShellSkeleton";

// Root fallback: shown instantly when navigating between top-level areas
// (e.g. marketing → dashboard) and streamed first on a hard reload, so the
// browser paints something before any server data is ready.
export default function RootLoading() {
  return <FullScreenLoader />;
}
