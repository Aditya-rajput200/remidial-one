"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, LogOut } from "lucide-react";
import { useState } from "react";
import type { DashboardNavItem } from "@/lib/content/dashboardNav";
import { Logo } from "@/components/layout/Logo";
import { useSession } from "@/lib/auth/SessionProvider";
import { cn } from "@/lib/cn";

export function Sidebar({ items }: { items: DashboardNavItem[] }) {
  const pathname = usePathname();
  const { logout } = useSession();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={cn(
        "hidden shrink-0 flex-col border-r border-border bg-white transition-[width] duration-200 lg:flex",
        collapsed ? "w-20" : "w-64"
      )}
    >
      <div className={cn("flex h-18 items-center border-b border-border", collapsed ? "justify-center px-3" : "justify-between px-6")}>
        {!collapsed && <Logo />}
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink"
        >
          {collapsed ? <ChevronRight className="h-5 w-5" aria-hidden /> : <ChevronLeft className="h-5 w-5" aria-hidden />}
        </button>
      </div>
      <nav aria-label="Dashboard" className={cn("flex flex-1 flex-col gap-1 overflow-y-auto", collapsed ? "items-center p-3" : "p-4")}>
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              title={collapsed ? item.label : undefined}
              className={cn(
                "flex items-center rounded-xl py-2.5 text-sm font-medium transition-colors duration-200",
                collapsed ? "h-11 w-11 justify-center" : "w-full gap-3 px-3.5",
                active ? "bg-ink text-white" : "text-ink/70 hover:bg-surface hover:text-ink"
              )}
            >
              <item.icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>
      <div className={cn("border-t border-border", collapsed ? "p-3" : "p-4")}>
        <button
          type="button"
          onClick={logout}
          aria-label="Log Out"
          title={collapsed ? "Log Out" : undefined}
          className={cn(
            "flex items-center rounded-xl py-2.5 text-sm font-medium text-muted transition-colors duration-200 hover:bg-surface hover:text-ink",
            collapsed ? "mx-auto h-11 w-11 justify-center" : "w-full gap-3 px-3.5"
          )}
        >
          <LogOut className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          {!collapsed && <span>Log Out</span>}
        </button>
      </div>
    </aside>
  );
}
