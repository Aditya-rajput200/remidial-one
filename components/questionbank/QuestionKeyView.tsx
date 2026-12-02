"use client";

import { Check } from "lucide-react";
import { MathText } from "@/components/assessment/MathText";

type Opt = { id: string; text: string; imageUrl?: string };

/**
 * Teacher/reviewer rendering of a question *with* its answer key. Never use
 * this on a student-facing screen (student views go through lib/assessment/dto.ts).
 */
export function QuestionKeyView({ type, text, content }: { type: string; text: string; content: unknown }) {
  const c = (content ?? {}) as Record<string, unknown>;
  const options = (c.options as Opt[] | undefined) ?? [];
  const correctIds = new Set((c.correctOptionIds as string[] | undefined) ?? []);

  return (
    <div className="flex flex-col gap-3 text-sm">
      <MathText text={text} className="text-ink" />
      {options.length ? (
        <ul className="flex flex-col gap-1.5">
          {options.map((o) => (
            <li key={o.id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${correctIds.has(o.id) ? "border-ink bg-lime-soft/50" : "border-border"}`}>
              {correctIds.has(o.id) ? <Check className="h-4 w-4 shrink-0" aria-label="Correct" /> : <span className="w-4" />}
              <span>{o.text}</span>
              {o.imageUrl ? <span className="text-xs text-muted">(picture: {o.imageUrl})</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {type === "TRUE_FALSE" ? <p>Answer: <strong>{String(c.correctAnswer)}</strong></p> : null}
      {type === "FILL_BLANK" ? <p>Accepted: <strong>{((c.acceptedAnswers as string[]) ?? []).join(" / ")}</strong>{c.caseSensitive ? " (case sensitive)" : ""}</p> : null}
      {type === "NUMERICAL" ? <p>Answer: <strong>{String(c.correctValue)}</strong> {String(c.unit ?? "")} (± {String(c.tolerance ?? 0)})</p> : null}
      {type === "EQUATION" ? <p>Answer: <strong>{String(c.correctExpression)}</strong> (± {String(c.tolerance ?? 0)})</p> : null}
      {type === "MATCH_FOLLOWING" ? (
        <ul className="flex flex-col gap-1">
          {((c.correctPairs as { leftId: string; rightId: string }[]) ?? []).map((p) => (
            <li key={p.leftId}>
              {(c.left as Opt[]).find((l) => l.id === p.leftId)?.text} → <strong>{(c.right as Opt[]).find((r) => r.id === p.rightId)?.text}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      {type === "SEQUENCE" ? (
        <ol className="list-decimal pl-5">
          {((c.correctOrder as string[]) ?? []).map((id) => (
            <li key={id}>{(c.items as Opt[]).find((i) => i.id === id)?.text}</li>
          ))}
        </ol>
      ) : null}
      {typeof c.expectedAnswer === "string" && c.expectedAnswer ? <p>Model answer: {c.expectedAnswer}</p> : null}
      {typeof c.instructions === "string" && c.instructions ? <p>Instructions: {c.instructions}</p> : null}
    </div>
  );
}
