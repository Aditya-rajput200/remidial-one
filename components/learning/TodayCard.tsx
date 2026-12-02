"use client";

import Link from "next/link";
import { ArrowRight, Flame, PlayCircle, Sparkles } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { Button } from "@/components/ui/Button";
import { useStartSet } from "@/components/learning/useStartSet";
import type { LearningSummary } from "@/components/learning/types";

/**
 * "What should I learn today?" (brief §13). Every suggestion comes from the
 * student's own results (lib/mastery/recommend.ts) and says why. Renders
 * nothing until there's a learning profile, and nothing on errors (e.g. the
 * mastery migration not deployed yet) so it never blocks the dashboard.
 */
export function TodayCard() {
  const { data } = useApi<LearningSummary>("/api/learning/me");
  const { start, starting } = useStartSet();
  if (!data?.hasProfile) return null;

  const young = data.stage === "FOUNDATION";
  const recs = data.recommendations.slice(0, 3);

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5" aria-labelledby="today-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="today-heading" className="text-lg font-semibold text-ink">
          {young ? "Today's learning" : "What to learn today"}
        </h2>
        <div className="flex items-center gap-3 text-sm">
          <span className="flex items-center gap-1 font-medium text-ink" title="Days in a row">
            <Flame className="h-4 w-4 text-error" aria-hidden /> {data.progress.streak} day{data.progress.streak === 1 ? "" : "s"}
          </span>
          <Link href="/student/achievements" className="text-muted hover:text-ink">
            {data.progress.xp} XP
          </Link>
        </div>
      </div>

      {data.continueAttempt ? (
        <Link
          href={`/assessment/${data.continueAttempt.attemptId}/take`}
          className="flex items-center gap-3 rounded-xl border border-ink bg-ink px-4 py-3 text-white hover:bg-ink-soft"
        >
          <PlayCircle className="h-5 w-5 shrink-0" aria-hidden />
          <span className="flex-1 text-sm font-medium">Continue: {data.continueAttempt.title}</span>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      ) : null}

      {recs.length ? (
        <ul className="flex flex-col gap-2">
          {recs.map((r, i) => {
            const key = `${r.kind}:${r.subjectId}:${i}`;
            return (
              <li key={key} className="flex flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <p className="text-sm font-medium text-ink">{r.title}</p>
                  <p className="text-xs text-muted">
                    {r.reason} · about {r.minutes} min
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={i === 0 && !data.continueAttempt ? "primary-black" : "secondary-outline"}
                  disabled={starting !== null}
                  onClick={() =>
                    start(key, {
                      kind: r.kind,
                      subjectId: r.subjectId,
                      topicIds: r.kind === "DIAGNOSTIC" ? [] : r.topicIds,
                      difficultyLevel: null,
                    })
                  }
                >
                  {starting === key ? "Starting…" : "Start"}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Sparkles className="h-4 w-4" aria-hidden /> Nothing due — try a practice set in the{" "}
          <Link href="/student/practice" className="font-medium text-ink underline">
            practice centre
          </Link>
          .
        </p>
      )}
    </section>
  );
}
