"use client";

import Link from "next/link";
import { Bookmark, Flame, Trophy } from "lucide-react";
import { useApi } from "@/lib/client/apiCache";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SkeletonCardGrid } from "@/components/dashboard/DashboardSkeletons";
import { StatCard } from "@/components/dashboard/StatCard";
import { cn } from "@/lib/cn";
import { BADGES, XP, type BadgeCode } from "@/lib/gamification/rules";
import { MASTERY_LEVELS } from "@/lib/mastery/compute";
import type { LearningSummary } from "@/components/learning/types";

/**
 * Personal progress only (§B14): XP, streak, badges and the mastery ladder.
 * No leaderboard or comparison with other students — by design for children.
 */
export default function AchievementsPage() {
  const { data } = useApi<LearningSummary>("/api/learning/me");
  if (!data) return <SkeletonCardGrid count={3} />;
  const earned = new Set(data.progress.badges.map((b) => b.code));
  const young = data.stage === "FOUNDATION";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={young ? "My stars and badges" : "Achievements"}
        description="Earned by learning a little every day and getting better — not by racing anyone."
        action={
          <Link href="/student/bookmarks" className="flex items-center gap-1.5 text-sm font-medium text-ink underline">
            <Bookmark className="h-4 w-4" aria-hidden /> Saved questions
          </Link>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={Trophy} value={data.progress.xp} label="XP" />
        <StatCard icon={Flame} value={data.progress.streak} label={`Day streak`} />
        <StatCard icon={Flame} value={data.progress.activeDaysLast14} label="Active days (last 2 weeks)" />
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Badges</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(BADGES) as BadgeCode[]).map((code) => (
            <li
              key={code}
              className={cn("flex flex-col gap-1 rounded-2xl border p-4", earned.has(code) ? "border-lime bg-lime-soft/40" : "border-border bg-white opacity-60")}
            >
              <span className="text-2xl" aria-hidden>{BADGES[code].emoji}</span>
              <span className="text-sm font-semibold text-ink">{BADGES[code].name}</span>
              <span className="text-xs text-muted">{BADGES[code].description}</span>
              <span className="text-xs font-medium text-ink">{earned.has(code) ? "Earned" : "Not yet"}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-border bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">How you earn XP</h2>
        <ul className="grid gap-1 text-sm text-ink sm:grid-cols-2">
          <li>+{XP.FIRST_CORRECT} for each question you get right the first time</li>
          <li>+{XP.SET_COMPLETED} for finishing a set (taking your time)</li>
          <li>+{XP.LEVEL_UP} each time a topic moves up a level</li>
          <li>+{XP.DAILY_GOAL} for answering 5 questions in a day</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-border bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Topic levels</h2>
        <ol className="flex flex-col gap-1 text-sm">
          {MASTERY_LEVELS.map((l) => (
            <li key={l.level}>
              <strong className="text-ink">
                {l.level}. {l.name}
              </strong>{" "}
              <span className="text-muted">— {l.meaning}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-muted">Moving up past level 2 needs practice on more than one day, so it shows real, lasting progress.</p>
      </section>
    </div>
  );
}
