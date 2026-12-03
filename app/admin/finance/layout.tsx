import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { FinanceShell } from "@/components/admin/finance/FinanceShell";
import { PageSkeleton } from "@/components/admin/finance/ui";

export const metadata: Metadata = { title: "Business & Finance" };

// The shell reads the date range from the URL (useSearchParams), so it sits
// behind Suspense. Every number on these pages comes from
// /api/admin/finance/*, which checks the finance permissions on the server.
export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FinanceShell>{children}</FinanceShell>
    </Suspense>
  );
}
