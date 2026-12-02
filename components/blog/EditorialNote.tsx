import Link from "next/link";
import { ShieldCheck } from "lucide-react";

/**
 * Transparency block: who wrote it, who checked it, and how to report an
 * error. Only states what actually happened to this post — the review line
 * appears only when an editor really reviewed it (BlogPost.reviewedBy).
 */
export function EditorialNote({
  authorName,
  authorKind,
  reviewerName,
  reviewedAt,
  updatedAt,
}: {
  authorName: string;
  authorKind: "writer" | "editorial" | "staff";
  reviewerName: string | null;
  reviewedAt: Date | null;
  updatedAt: Date | null;
}) {
  const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  return (
    <aside className="mt-10 flex gap-3 rounded-2xl border border-lime/40 bg-lime-soft/40 p-5 text-sm leading-relaxed text-ink/80">
      <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-lime-ink" aria-hidden />
      <div className="flex flex-col gap-1.5">
        <p className="font-semibold text-ink">How this article was made</p>
        <p>
          {authorKind === "writer"
            ? `Written by ${authorName}, whose application and qualifications were reviewed by Remedial One before they could publish here.`
            : `Written by ${authorName} for the Remedial One editorial team.`}
          {reviewerName && reviewedAt ? ` Reviewed by ${reviewerName} on ${fmt(reviewedAt)} before publishing.` : null}
          {updatedAt ? ` Last updated ${fmt(updatedAt)}.` : null}
        </p>
        <p>
          Spotted something out of date or incorrect?{" "}
          <Link href="/contact" className="font-medium text-ink underline underline-offset-4">
            Tell us
          </Link>{" "}
          and we&apos;ll correct it.
        </p>
      </div>
    </aside>
  );
}
