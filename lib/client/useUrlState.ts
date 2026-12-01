"use client";

import { useCallback, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Table filters/pagination kept in the URL query, so navigating to a record
 * and pressing Back restores exactly the view the user left (the brief:
 * "preserve table filters and pagination when navigating back"). Uses
 * router.replace, so changing a filter doesn't stack history entries.
 */
export function useUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Remember the current view so breadcrumbs on detail pages can return to it.
  useEffect(() => {
    try {
      const qs = searchParams.toString();
      sessionStorage.setItem(`r1:list:${pathname}`, qs ? `${pathname}?${qs}` : pathname);
    } catch {
      /* storage unavailable */
    }
  }, [pathname, searchParams]);

  const get = useCallback((key: string, fallback = "") => searchParams.get(key) ?? fallback, [searchParams]);

  const set = useCallback(
    (patch: Record<string, string | number | null | undefined>, opts: { resetPage?: boolean } = { resetPage: true }) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined || value === "") next.delete(key);
        else next.set(key, String(value));
      }
      if (opts.resetPage && !("page" in patch)) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  return { get, set, searchParams };
}
