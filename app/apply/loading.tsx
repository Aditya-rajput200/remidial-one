import { SkeletonForm } from "@/components/dashboard/DashboardSkeletons";
import { Skeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-64" />
      <SkeletonForm fields={5} />
    </div>
  );
}
