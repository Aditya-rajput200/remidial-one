/**
 * Difficulty calibration (§B5): the band a question *behaves* like, from the
 * share of students who answered it correctly. Authored difficulty is never
 * changed automatically — a gap of 2+ levels only flags it for review.
 */
export function observedDifficultyLevel(pValue: number): 1 | 2 | 3 | 4 | 5 {
  if (pValue > 0.85) return 1;
  if (pValue > 0.7) return 2;
  if (pValue > 0.5) return 3;
  if (pValue > 0.3) return 4;
  return 5;
}
