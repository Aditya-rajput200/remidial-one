import Link from "next/link";

const href = (page: number) => (page === 1 ? "/blog" : `/blog/page/${page}`);

const base = "flex h-12 min-w-12 items-center justify-center rounded-full border px-4 text-sm font-medium";

/** Plain links, so every post is reachable without JavaScript. */
export function BlogPagination({ page, totalPages }: { page: number; totalPages: number }) {
  if (totalPages < 2) return null;
  return (
    <nav aria-label="Blog pages" className="flex flex-wrap items-center justify-center gap-2">
      {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
        <Link
          key={n}
          href={href(n)}
          aria-label={`Page ${n}`}
          aria-current={n === page ? "page" : undefined}
          className={`${base} ${n === page ? "border-ink text-ink" : "border-border text-muted hover:border-border-strong hover:text-ink"}`}
        >
          {n}
        </Link>
      ))}
    </nav>
  );
}
