/**
 * The 5-level Class 3–12 difficulty scale (§B5) and its mapping to the older
 * 4-value enum that existing screens and filters still use. Pure/client-safe.
 */
export type DifficultyLevel = 1 | 2 | 3 | 4 | 5;
export type LegacyDifficulty = "EASY" | "MEDIUM" | "HARD" | "VERY_HARD";

export const DIFFICULTY_LEVELS: { level: DifficultyLevel; label: string }[] = [
  { level: 1, label: "1 · Basic / Foundation" },
  { level: 2, label: "2 · Easy" },
  { level: 3, label: "3 · Moderate" },
  { level: 4, label: "4 · Difficult" },
  { level: 5, label: "5 · Advanced / HOTS" },
];

export function levelToLegacy(level: number): LegacyDifficulty {
  if (level <= 2) return "EASY";
  if (level === 3) return "MEDIUM";
  if (level === 4) return "HARD";
  return "VERY_HARD";
}

/** Same mapping the migration backfill used. */
export function legacyToLevel(difficulty: LegacyDifficulty): DifficultyLevel {
  return difficulty === "EASY" ? 2 : difficulty === "MEDIUM" ? 3 : difficulty === "HARD" ? 4 : 5;
}

/**
 * Resolves the pair to store. An explicit level wins; otherwise a changed
 * legacy enum moves the level; otherwise the current level is kept.
 */
export function resolveDifficulty(input: {
  difficultyLevel?: number;
  difficulty?: LegacyDifficulty;
  currentLevel?: number;
}): { difficultyLevel: DifficultyLevel; difficulty: LegacyDifficulty } {
  const level = (input.difficultyLevel ??
    (input.difficulty ? legacyToLevel(input.difficulty) : undefined) ??
    input.currentLevel ??
    3) as DifficultyLevel;
  return { difficultyLevel: level, difficulty: levelToLegacy(level) };
}
