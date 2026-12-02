-- One-off repair (2026-12-02): the curriculum tables were created with
-- `prisma db push`, which skipped the hand-written tail of migration
-- 20261202090000_curriculum_layer. This applies exactly that tail. Safe to
-- re-run (IF NOT EXISTS / DO-blocks). After it succeeds, mark the migration
-- applied so `migrate deploy` doesn't try to recreate the tables:
--   npx prisma db execute --file prisma/fixups/20261202_curriculum_constraints.sql
--   npx prisma migrate resolve --applied 20261202090000_curriculum_layer

DO $$ BEGIN
  ALTER TABLE "Syllabus" ADD CONSTRAINT "Syllabus_classLevel_check" CHECK ("classLevel" BETWEEN 3 AND 12);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "StudentAcademicProfile" ADD CONSTRAINT "StudentAcademicProfile_classLevel_check" CHECK ("classLevel" BETWEEN 3 AND 12);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "AcademicYear" ADD CONSTRAINT "AcademicYear_dates_check" CHECK ("endsOn" > "startsOn");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "TopicPrerequisite" ADD CONSTRAINT "TopicPrerequisite_not_self_check" CHECK ("topicId" <> "prerequisiteTopicId");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "Topic" ADD CONSTRAINT "Topic_not_own_parent_check" CHECK ("parentTopicId" IS NULL OR "parentTopicId" <> "id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Chapter_legacy_subjectId_name_key" ON "Chapter"("subjectId", "name") WHERE "syllabusId" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "Syllabus_one_active_key" ON "Syllabus"("boardId", "classLevel", "subjectId", "academicYearId") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX IF NOT EXISTS "AcademicYear_one_current_key" ON "AcademicYear"("isCurrent") WHERE "isCurrent";
