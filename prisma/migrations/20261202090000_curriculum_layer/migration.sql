-- Class 3–12 Phase 3a — curriculum layer (2026-12-02).
-- docs/class-3-12-assessment-ecosystem.md, Part C.
--
-- Additive. New: Board, AcademicYear, Syllabus, LearningObjective,
-- TopicPrerequisite, Misconception, StudentAcademicProfile,
-- StudentAcademicSubject. Chapter gains a nullable syllabusId, Topic gains a
-- nullable parentTopicId + conceptKey. No existing row is changed: every
-- current chapter keeps syllabusId = NULL ("legacy"), so mentor-built tests
-- are unaffected.
--
-- The one non-additive step: Chapter's unique (subjectId, name) is replaced by
-- (syllabusId, name), because the same chapter name must be allowed in
-- different classes/boards of one subject. Legacy uniqueness is kept by a
-- PARTIAL unique index (subjectId, name) WHERE syllabusId IS NULL, added at
-- the end — Prisma can't model partial indexes, so it lives only here.
-- Same for "at most one ACTIVE syllabus per board+class+subject+year".
-- If `prisma migrate dev` is ever run against a scratch DB it will propose
-- dropping these two indexes; don't accept that.


-- CreateEnum
CREATE TYPE "BoardKind" AS ENUM ('CENTRAL', 'STATE', 'INTERNATIONAL', 'OTHER');

-- CreateEnum
CREATE TYPE "SyllabusStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

-- DropIndex
DROP INDEX "Chapter_subjectId_name_key";

-- AlterTable
ALTER TABLE "Chapter" ADD COLUMN     "syllabusId" TEXT;

-- AlterTable
ALTER TABLE "Topic" ADD COLUMN     "conceptKey" TEXT,
ADD COLUMN     "parentTopicId" TEXT;

-- CreateTable
CREATE TABLE "Board" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "BoardKind" NOT NULL DEFAULT 'OTHER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Board_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AcademicYear" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AcademicYear_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Syllabus" (
    "id" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "classLevel" SMALLINT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "SyllabusStatus" NOT NULL DEFAULT 'DRAFT',
    "title" TEXT,
    "notes" TEXT,
    "clonedFromId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "publishedById" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Syllabus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningObjective" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "cognitiveLevel" "CognitiveLevel",
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningObjective_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TopicPrerequisite" (
    "topicId" TEXT NOT NULL,
    "prerequisiteTopicId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TopicPrerequisite_pkey" PRIMARY KEY ("topicId","prerequisiteTopicId")
);

-- CreateTable
CREATE TABLE "Misconception" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Misconception_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentAcademicProfile" (
    "studentId" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "classLevel" SMALLINT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "stream" TEXT,
    "preferredLanguage" TEXT NOT NULL DEFAULT 'en',
    "learningGoals" TEXT,
    "upcomingExam" TEXT,
    "difficultTopics" TEXT,
    "examTracks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentAcademicProfile_pkey" PRIMARY KEY ("studentId")
);

-- CreateTable
CREATE TABLE "StudentAcademicSubject" (
    "studentId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentAcademicSubject_pkey" PRIMARY KEY ("studentId","subjectId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Board_code_key" ON "Board"("code");

-- CreateIndex
CREATE INDEX "Board_isActive_order_idx" ON "Board"("isActive", "order");

-- CreateIndex
CREATE UNIQUE INDEX "AcademicYear_label_key" ON "AcademicYear"("label");

-- CreateIndex
CREATE INDEX "Syllabus_status_idx" ON "Syllabus"("status");

-- CreateIndex
CREATE INDEX "Syllabus_subjectId_idx" ON "Syllabus"("subjectId");

-- CreateIndex
CREATE INDEX "Syllabus_boardId_classLevel_academicYearId_status_idx" ON "Syllabus"("boardId", "classLevel", "academicYearId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Syllabus_boardId_classLevel_subjectId_academicYearId_versio_key" ON "Syllabus"("boardId", "classLevel", "subjectId", "academicYearId", "version");

-- CreateIndex
CREATE INDEX "LearningObjective_topicId_order_idx" ON "LearningObjective"("topicId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "LearningObjective_topicId_code_key" ON "LearningObjective"("topicId", "code");

-- CreateIndex
CREATE INDEX "TopicPrerequisite_prerequisiteTopicId_idx" ON "TopicPrerequisite"("prerequisiteTopicId");

-- CreateIndex
CREATE UNIQUE INDEX "Misconception_topicId_code_key" ON "Misconception"("topicId", "code");

-- CreateIndex
CREATE INDEX "StudentAcademicProfile_boardId_classLevel_idx" ON "StudentAcademicProfile"("boardId", "classLevel");

-- CreateIndex
CREATE INDEX "StudentAcademicSubject_subjectId_idx" ON "StudentAcademicSubject"("subjectId");

-- CreateIndex
CREATE INDEX "Chapter_syllabusId_order_idx" ON "Chapter"("syllabusId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "Chapter_syllabusId_name_key" ON "Chapter"("syllabusId", "name");

-- CreateIndex
CREATE INDEX "Topic_parentTopicId_idx" ON "Topic"("parentTopicId");

-- CreateIndex
CREATE INDEX "Topic_conceptKey_idx" ON "Topic"("conceptKey");

-- AddForeignKey
ALTER TABLE "Chapter" ADD CONSTRAINT "Chapter_syllabusId_fkey" FOREIGN KEY ("syllabusId") REFERENCES "Syllabus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Topic" ADD CONSTRAINT "Topic_parentTopicId_fkey" FOREIGN KEY ("parentTopicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Syllabus" ADD CONSTRAINT "Syllabus_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Syllabus" ADD CONSTRAINT "Syllabus_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Syllabus" ADD CONSTRAINT "Syllabus_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Syllabus" ADD CONSTRAINT "Syllabus_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningObjective" ADD CONSTRAINT "LearningObjective_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopicPrerequisite" ADD CONSTRAINT "TopicPrerequisite_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopicPrerequisite" ADD CONSTRAINT "TopicPrerequisite_prerequisiteTopicId_fkey" FOREIGN KEY ("prerequisiteTopicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Misconception" ADD CONSTRAINT "Misconception_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAcademicProfile" ADD CONSTRAINT "StudentAcademicProfile_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAcademicProfile" ADD CONSTRAINT "StudentAcademicProfile_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAcademicProfile" ADD CONSTRAINT "StudentAcademicProfile_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAcademicSubject" ADD CONSTRAINT "StudentAcademicSubject_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentAcademicProfile"("studentId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAcademicSubject" ADD CONSTRAINT "StudentAcademicSubject_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written (not expressible in schema.prisma) --------------------------

ALTER TABLE "Syllabus" ADD CONSTRAINT "Syllabus_classLevel_check" CHECK ("classLevel" BETWEEN 3 AND 12);
ALTER TABLE "StudentAcademicProfile" ADD CONSTRAINT "StudentAcademicProfile_classLevel_check" CHECK ("classLevel" BETWEEN 3 AND 12);
ALTER TABLE "AcademicYear" ADD CONSTRAINT "AcademicYear_dates_check" CHECK ("endsOn" > "startsOn");
ALTER TABLE "TopicPrerequisite" ADD CONSTRAINT "TopicPrerequisite_not_self_check" CHECK ("topicId" <> "prerequisiteTopicId");
ALTER TABLE "Topic" ADD CONSTRAINT "Topic_not_own_parent_check" CHECK ("parentTopicId" IS NULL OR "parentTopicId" <> "id");

CREATE UNIQUE INDEX "Chapter_legacy_subjectId_name_key" ON "Chapter"("subjectId", "name") WHERE "syllabusId" IS NULL;
CREATE UNIQUE INDEX "Syllabus_one_active_key" ON "Syllabus"("boardId", "classLevel", "subjectId", "academicYearId") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "AcademicYear_one_current_key" ON "AcademicYear"("isCurrent") WHERE "isCurrent";
