import type { ReactNode } from "react";
import { Logo } from "@/components/layout/Logo";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonList, SkeletonStatCards } from "@/components/dashboard/DashboardSkeletons";

/**
 * Generic in-page placeholder (title + stat row + list). Used by every
 * dashboard `loading.tsx`, so navigation paints this instantly while the
 * route's code/data streams in.
 */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-8 w-56 sm:h-9" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <SkeletonStatCards count={4} />
      <SkeletonList rows={4} />
    </div>
  );
}

/**
 * Server-renderable stand-in for DashboardShell (sidebar + top bar + content)
 * with no session/client dependencies. Dashboard layouts stream this as their
 * `<Suspense>` fallback, so the page frame appears immediately — on hard
 * reloads and on navigation into the dashboard — while the session is
 * verified against the database.
 */
export function DashboardShellSkeleton({ children }: { children?: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-white lg:flex">
        <div className="flex h-18 items-center border-b border-border px-6">
          <Logo />
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3.5 py-2.5">
              <Skeleton className="h-5 w-5 rounded-md" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ))}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-border bg-white px-4 sm:px-6 lg:h-18 lg:px-8">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-full" />
            <Skeleton className="h-9 w-9 rounded-full" />
          </div>
        </header>
        <main className="flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-10">{children ?? <PageSkeleton />}</main>
      </div>
    </div>
  );
}

/** Centered full-screen loader for chrome-less areas (session room, test-taking, booking). */
export function FullScreenLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface" aria-busy="true">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-ink" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  );
}
