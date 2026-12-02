import { Star } from "lucide-react";
import { cn } from "@/lib/cn";
import { MASTERY_NAMES } from "@/components/learning/types";

/**
 * One mastery level, shown the way each class group reads best (§B5):
 * Classes 3–5 see stars only, 6–8 the level name, 9–12 the name + score.
 */
export function MasteryBadge({
  level,
  score,
  stage,
  className,
}: {
  level: number;
  score?: number;
  stage: "FOUNDATION" | "CONCEPTUAL" | "EXCELLENCE" | null;
  className?: string;
}) {
  const stars = (
    <span className="inline-flex" aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("h-3.5 w-3.5", n <= level ? "fill-lime text-lime" : "text-border-strong")} />
      ))}
    </span>
  );
  const label = `${MASTERY_NAMES[level] ?? "Foundation"}${stage === "EXCELLENCE" && score !== undefined ? ` · ${Math.round(score * 100)}%` : ""}`;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted", className)} title={`Level ${level}: ${MASTERY_NAMES[level]}`}>
      {stars}
      <span className={stage === "FOUNDATION" ? "sr-only" : undefined}>{label}</span>
    </span>
  );
}
