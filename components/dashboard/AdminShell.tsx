"use client";

import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { adminNav, adminBottomNav } from "@/lib/content/dashboardNav";
import { usePermissions } from "@/lib/client/usePermissions";

// The nav config carries Lucide icon component references, which aren't
// serializable across the server/client boundary. Importing it here (client
// side) instead of in the server-component admin layout avoids passing
// non-plain-object props from a Server Component into a Client Component.
//
// Entries that declare a `permission` are hidden from staff without it (e.g. a
// counsellor doesn't see Payments they can't open). Until permissions load,
// everything shows, so the nav never flickers empty; the APIs enforce access
// regardless.
export function AdminShell({ children }: { children: ReactNode }) {
  const perms = usePermissions();
  const items = perms.loaded ? adminNav.filter((item) => !item.permission || perms.can(item.permission)) : adminNav;
  return (
    <DashboardShell navItems={items} bottomNavItems={adminBottomNav}>
      {children}
    </DashboardShell>
  );
}
