import { Quote, Star } from "lucide-react";
import { Section } from "@/components/ui/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { getPublishedTestimonials } from "@/lib/reviews/reviews.server";
import { STAGE_LABEL } from "@/lib/reviews/shared";

// Real parent reviews, shown only with the parent's consent and after staff
// publish them (/admin/reviews). Renders nothing until there is at least one.
// Deliberately no Review/AggregateRating JSON-LD: Google treats reviews an
// organisation hosts about itself as self-serving and won't show stars for
// them, so the markup would add nothing but risk.
export async function ParentTestimonials({ tone = "white", title = "What parents say" }: { tone?: "white" | "surface"; title?: string }) {
  const items = await getPublishedTestimonials(6);
  if (items.length === 0) return null;
  return (
    <Section tone={tone}>
      <SectionHeading
        eyebrow="Parent reviews"
        title={title}
        description="Shared by parents through their private feedback link and published with their permission. Names are shown as the parent chose."
      />
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((t) => (
          <li key={t.id} className="flex flex-col rounded-2xl border border-border bg-white p-5">
            <div className="flex items-center justify-between">
              <div className="flex gap-0.5" role="img" aria-label={`Rated ${t.rating} out of 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={n <= t.rating ? "h-4 w-4 fill-amber-400 text-amber-400" : "h-4 w-4 text-border-strong"} aria-hidden />
                ))}
              </div>
              <Quote className="h-5 w-5 text-lime-deep" aria-hidden />
            </div>
            <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-ink/85">{t.comment}</blockquote>
            <p className="mt-4 text-sm font-semibold text-ink">
              {t.displayName}
              {t.city ? <span className="font-normal text-muted">, {t.city}</span> : null}
            </p>
            <p className="text-xs text-muted">
              {STAGE_LABEL[t.stage] === "Manual" ? "Parent" : STAGE_LABEL[t.stage]} · {new Date(t.submittedAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
