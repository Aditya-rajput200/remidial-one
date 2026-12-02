/**
 * Age-appropriate motivation (§B14). Pure and client-safe. XP rewards
 * effort, consistency and improvement — not guessing or grinding:
 * - a question version only ever earns "correct" XP once per student
 *   (retakes and re-generated sets earn nothing new),
 * - a finished set only counts with ≥ 3 answered items and ≥ 3 s per answer,
 * - a mastery level only earns XP the first time it's reached.
 */

export const XP = {
  FIRST_CORRECT: 10,
  SET_COMPLETED: 20,
  LEVEL_UP: 50,
  DAILY_GOAL: 15,
} as const;

export const DAILY_GOAL_ITEMS = 5;
export const MIN_SECONDS_PER_ANSWER = 3;

export type BadgeCode = "FIRST_SET" | "STREAK_3" | "STREAK_7" | "LEVEL_UP" | "TOPIC_ADVANCED" | "CORRECT_50" | "CORRECT_200";

export const BADGES: Record<BadgeCode, { name: string; description: string; emoji: string }> = {
  FIRST_SET: { name: "First steps", description: "Finished your first practice set or test", emoji: "🌱" },
  STREAK_3: { name: "On a roll", description: "Learned 3 days in a row", emoji: "🔥" },
  STREAK_7: { name: "Week warrior", description: "Learned 7 days in a row", emoji: "🏅" },
  LEVEL_UP: { name: "Levelling up", description: "Moved up a mastery level in a topic", emoji: "⬆️" },
  TOPIC_ADVANCED: { name: "Topic expert", description: "Reached Advanced in a topic", emoji: "⭐" },
  CORRECT_50: { name: "Half century", description: "50 questions answered correctly", emoji: "🎯" },
  CORRECT_200: { name: "Double century", description: "200 questions answered correctly", emoji: "🏆" },
};

/** Consecutive study days ending today or yesterday (so a streak survives until a day is actually missed). */
export function currentStreak(activeDayKeys: number[], todayKey: number): number {
  const days = new Set(activeDayKeys);
  let start = days.has(todayKey) ? todayKey : days.has(todayKey - 1) ? todayKey - 1 : null;
  if (start === null) return 0;
  let streak = 0;
  while (days.has(start)) {
    streak += 1;
    start -= 1;
  }
  return streak;
}

export function earnedBadges(stats: {
  setsCompleted: number;
  streak: number;
  levelUps: number;
  maxTopicLevel: number;
  correctAwards: number;
}): BadgeCode[] {
  const out: BadgeCode[] = [];
  if (stats.setsCompleted >= 1) out.push("FIRST_SET");
  if (stats.streak >= 3) out.push("STREAK_3");
  if (stats.streak >= 7) out.push("STREAK_7");
  if (stats.levelUps >= 1) out.push("LEVEL_UP");
  if (stats.maxTopicLevel >= 4) out.push("TOPIC_ADVANCED");
  if (stats.correctAwards >= 50) out.push("CORRECT_50");
  if (stats.correctAwards >= 200) out.push("CORRECT_200");
  return out;
}

export function setQualifies(answered: number, timeSpentSeconds: number | null): boolean {
  if (answered < 3) return false;
  if (timeSpentSeconds === null) return true;
  return timeSpentSeconds / answered >= MIN_SECONDS_PER_ANSWER;
}
