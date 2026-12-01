"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

const KEY = (path: string) => `r1:list:${path}`;

/** Called by list pages so a breadcrumb back to them restores filters/page. */
export function rememberListUrl(path: string, fullUrl: string) {
  try {
    sessionStorage.setItem(KEY(path), fullUrl);
  } catch {
    // storage unavailable (private mode) — breadcrumbs just use the bare path
  }
}

function useRemembered(path: string) {
  const [href, setHref] = useState(path);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY(path));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage is only readable after mount
      if (saved) setHref(saved);
    } catch {
      /* ignore */
    }
  }, [path]);
  return href;
}

function Crumb({ path, name }: { path: string; name: string }) {
  const href = useRemembered(path);
  return (
    <Link href={href} className="hover:text-ink">
      {name}
    </Link>
  );
}

/**
 * Admin breadcrumbs: no JSON-LD (unlike the marketing Breadcrumbs), and each
 * ancestor list link returns to the filters the user left it with.
 */
export function AdminBreadcrumbs({ items }: { items: { name: string; path: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <span key={`${item.path}-${index}`} className="flex items-center gap-1.5">
            {isLast ? <span className="font-medium text-ink">{item.name}</span> : <Crumb path={item.path} name={item.name} />}
            {!isLast ? <ChevronRight className="h-3.5 w-3.5" aria-hidden /> : null}
          </span>
        );
      })}
    </nav>
  );
}
