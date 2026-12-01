-- Student IDs (2026-12-01): A01..A99, B01..Z99, AA01.. assigned by the database.
-- Additive. One new sequence, two functions, one column (backfilled oldest
-- first, then NOT NULL + unique). Nothing existing is altered or dropped.

CREATE SEQUENCE IF NOT EXISTS "student_code_seq" START 1;

-- n -> letters (bijective base 26: A..Z, AA..) + two digits 01..99.
-- Mirrored in lib/students/code.ts formatStudentCode().
CREATE OR REPLACE FUNCTION student_code_format(n bigint) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE
  b bigint := (n - 1) / 99;
  num int := ((n - 1) % 99) + 1;
  letters text := '';
BEGIN
  LOOP
    letters := chr(65 + (b % 26)::int) || letters;
    b := b / 26 - 1;
    EXIT WHEN b < 0;
  END LOOP;
  RETURN letters || lpad(num::text, 2, '0');
END
$fn$;

CREATE OR REPLACE FUNCTION next_student_code() RETURNS text
LANGUAGE sql VOLATILE AS $fn$ SELECT student_code_format(nextval('student_code_seq')) $fn$;

ALTER TABLE "StudentProfile" ADD COLUMN "studentCode" TEXT;

-- Existing students, in the order they joined.
WITH ordered AS (
  SELECT "id", row_number() OVER (ORDER BY "createdAt", "id") AS rn FROM "StudentProfile"
)
UPDATE "StudentProfile" s SET "studentCode" = student_code_format(o.rn) FROM ordered o WHERE o."id" = s."id";

-- Continue the sequence after the backfill (is_called=false on an empty table so the first code is A01).
SELECT setval('student_code_seq', GREATEST((SELECT count(*) FROM "StudentProfile"), 1), (SELECT count(*) FROM "StudentProfile") > 0);

ALTER TABLE "StudentProfile" ALTER COLUMN "studentCode" SET DEFAULT next_student_code();
ALTER TABLE "StudentProfile" ALTER COLUMN "studentCode" SET NOT NULL;
CREATE UNIQUE INDEX "StudentProfile_studentCode_key" ON "StudentProfile"("studentCode");
