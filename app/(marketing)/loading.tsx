import { Container } from "@/components/ui/Container";
import { Skeleton } from "@/components/ui/Skeleton";

// Header/footer stay mounted (they live in the marketing layout); only the
// page body swaps to this placeholder while the next page streams in.
export default function MarketingLoading() {
  return (
    <div className="py-16 sm:py-20" aria-busy="true" aria-label="Loading">
      <Container className="flex flex-col gap-10">
        <div className="flex max-w-3xl flex-col gap-4">
          <Skeleton className="h-4 w-32 rounded-full" />
          <Skeleton className="h-10 w-full sm:h-12" />
          <Skeleton className="h-10 w-4/5 sm:h-12" />
          <Skeleton className="h-4 w-full max-w-xl" />
          <Skeleton className="h-4 w-2/3 max-w-md" />
          <div className="mt-2 flex gap-3">
            <Skeleton className="h-11 w-36 rounded-full" />
            <Skeleton className="h-11 w-32 rounded-full" />
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      </Container>
    </div>
  );
}
