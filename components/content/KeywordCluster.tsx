import Link from "next/link";
import { Search } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { keywordsFor, keywordHref } from "@/lib/seo/keywords";

// Visible "Popular searches" block for landing pages. Server-rendered, so the
// terms are crawlable text. Each term links to the page that owns that search
// intent (descriptive internal anchors); terms this page itself owns stay as
// plain text, so a page never links to itself.

export function KeywordCluster({
  path,
  topic,
  keywords,
  tone = "white",
}: {
  /** The current page's path, e.g. "/online-tuition/maths". */
  path: string;
  /** Short topic for the heading, e.g. "online maths tuition". */
  topic: string;
  /** Override the cluster from lib/seo/keywords.ts. */
  keywords?: string[];
  tone?: "white" | "surface";
}) {
  const list = keywords ?? keywordsFor(path);
  if (list.length === 0) return null;

  return (
    <Section tone={tone} className="py-10 sm:py-12 lg:py-14" id="popular-searches">
      <div className="max-w-4xl">
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          <Search className="h-5 w-5 text-lime-deep" aria-hidden />
          Popular searches for {topic}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
          This page answers searches like the ones below. Highlighted terms are covered right here; the others link to the page that covers them in more detail.
        </p>
        <ul className="mt-5 flex flex-wrap gap-2">
          {list.map((k) => {
            const href = keywordHref(k);
            const chip = "inline-flex items-center rounded-full border px-3 py-1.5 text-sm";
            return (
              <li key={k}>
                {href && href !== path ? (
                  <Link href={href} className={`${chip} border-border bg-white text-ink transition hover:border-ink`}>
                    {k}
                  </Link>
                ) : (
                  <span className={`${chip} border-lime-deep/30 bg-lime-soft font-medium text-ink`}>{k}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </Section>
  );
}
