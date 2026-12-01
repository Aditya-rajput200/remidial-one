// Class-level matching between a student's class ("Class 8", "classes-5-8",
// "Classes 9–10") and a teacher's eligible grade bands (Grade.range "5–8").
// Pure and client-safe.

/** The class numbers a label covers: "Class 8" → [8]; "classes-5-8" → [5,6,7,8]. */
export function classNumbers(label: string | null | undefined): number[] {
  if (!label) return [];
  const nums = (label.match(/\d{1,2}/g) ?? []).map(Number).filter((n) => n >= 1 && n <= 12);
  if (nums.length === 0) return [];
  if (nums.length >= 2 && /\d\s*(?:-|–|—|to)\s*\d/i.test(label)) {
    const [a, b] = [Math.min(nums[0], nums[1]), Math.max(nums[0], nums[1])];
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  return [...new Set(nums)];
}

/**
 * Whether a teacher's grade bands cover the student's class.
 * `null` = can't tell (the student's class is unknown or the teacher has no
 * bands recorded) — reported as unknown, never as a match or a mismatch.
 */
export function teachesClass(studentClass: string | null | undefined, gradeRanges: string[]): boolean | null {
  const wanted = classNumbers(studentClass);
  if (wanted.length === 0 || gradeRanges.length === 0) return null;
  const covered = new Set(gradeRanges.flatMap((r) => classNumbers(r)));
  return wanted.some((n) => covered.has(n));
}

/** "classes-5-8" → "Classes 5–8"; anything already readable is returned as-is. */
export function classLabel(value: string | null | undefined): string {
  if (!value) return "—";
  const slug = /^classes?-(\d{1,2})(?:-(\d{1,2}))?$/i.exec(value.trim());
  if (!slug) return value;
  return slug[2] ? `Classes ${slug[1]}–${slug[2]}` : `Class ${slug[1]}`;
}
