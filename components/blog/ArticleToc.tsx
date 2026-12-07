import { ListTree } from "lucide-react";
import type { TocItem } from "@/lib/blog/headings";
import { cn } from "@/lib/cn";

/** "In this article" jump list. Collapsed by default; plain <details>, no JS. */
export function ArticleToc({ items }: { items: TocItem[] }) {
  if (items.length < 3) return null;
  return (
    <details className="group mt-8 rounded-2xl border border-border bg-white p-5 shadow-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-ink">
        <ListTree className="h-4 w-4 text-lime-ink" aria-hidden />
        In this article
        <span className="ml-auto text-xs font-medium text-muted-2 group-open:hidden">Show</span>
        <span className="ml-auto hidden text-xs font-medium text-muted-2 group-open:inline">Hide</span>
      </summary>
      <nav aria-label="Table of contents" className="mt-3">
        <ol className="flex flex-col gap-1.5 text-sm">
          {items.map((item) => (
            <li key={item.id} className={cn(item.level === 3 && "pl-4")}>
              <a href={`#${item.id}`} className="text-muted transition-colors hover:text-ink">
                {item.text}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </details>
  );
}
