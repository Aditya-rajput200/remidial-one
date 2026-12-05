import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { checkHeadline } from "@/lib/blog/headline";

/**
 * Live Google Discover headline feedback under the post title field
 * (lib/blog/headline.ts). Advisory only — saving is never blocked here.
 */
export function HeadlineHints({ title }: { title: string }) {
  if (title.trim().length < 8) return null;
  const issues = checkHeadline(title);

  if (issues.length === 0) {
    return (
      <p className="inline-flex items-center gap-1.5 text-xs text-muted">
        <CheckCircle2 className="h-3.5 w-3.5 text-lime-ink" aria-hidden />
        Headline looks Discover-friendly: clear and factual.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-1" aria-label="Headline suggestions">
      {issues.map((issue) => (
        <li
          key={`${issue.check}-${issue.detail}`}
          className={`flex items-start gap-1.5 text-xs ${issue.level === "fail" ? "text-error" : "text-warning"}`}
        >
          {issue.level === "fail" ? (
            <XCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          ) : (
            <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          )}
          <span>
            <span className="font-medium">{issue.check}.</span> {issue.detail}
          </span>
        </li>
      ))}
    </ul>
  );
}
