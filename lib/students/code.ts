// Student IDs: a letter block + a two-digit number, e.g. A01 … A99, B01 … Z99,
// then AA01 … (bijective base-26 letters, so the space never runs out).
//
// The database assigns them (StudentProfile.studentCode defaults to
// next_student_code(), see prisma/migrations/20261201210000_student_code), so
// every creation path — signup, CRM webhook, counsellor onboarding — gets one
// without app code. This TypeScript mirror of the SQL student_code_format()
// exists for tests and for anything that needs to reason about the format.

export function formatStudentCode(n: number): string {
  if (!Number.isInteger(n) || n < 1) throw new RangeError("Student code sequence starts at 1");
  const block = Math.floor((n - 1) / 99);
  const num = ((n - 1) % 99) + 1;
  let letters = "";
  let b = block;
  do {
    letters = String.fromCharCode(65 + (b % 26)) + letters;
    b = Math.floor(b / 26) - 1;
  } while (b >= 0);
  return `${letters}${String(num).padStart(2, "0")}`;
}

/** Matches a student code typed into a search box ("a01", "B7" → normalised). */
export function parseStudentCodeQuery(q: string): string | null {
  const m = /^([a-z]{1,3})\s*-?\s*(\d{1,2})$/i.exec(q.trim());
  if (!m || Number(m[2]) === 0) return null;
  return `${m[1].toUpperCase()}${m[2].padStart(2, "0")}`;
}
