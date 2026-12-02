"use client";

import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { writerBottomNav, writerNav } from "@/lib/content/dashboardNav";

// The nav config carries Lucide icon components, which can't cross the
// server -> client boundary as props. Importing it here (client side) instead
// of in the server-component studio layout keeps the props plain — same
// reason AdminShell exists.
export function WriterShell({ children }: { children: ReactNode }) {
  return (
    <DashboardShell navItems={writerNav} bottomNavItems={writerBottomNav}>
      {children}
    </DashboardShell>
  );
}
