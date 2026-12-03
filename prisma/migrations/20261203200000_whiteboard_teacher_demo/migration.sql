-- Teacher demo classes get the same whiteboard as real classes.
-- A whiteboard is now owned by EITHER a booking OR a teacher demo.
-- Additive and safe for existing rows: every current whiteboard has a
-- bookingId, so the CHECK below holds for all of them.

-- AlterTable
ALTER TABLE "Whiteboard" ADD COLUMN     "teacherDemoId" TEXT,
ALTER COLUMN "bookingId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Whiteboard_teacherDemoId_key" ON "Whiteboard"("teacherDemoId");

-- AddForeignKey
ALTER TABLE "Whiteboard" ADD CONSTRAINT "Whiteboard_teacherDemoId_fkey" FOREIGN KEY ("teacherDemoId") REFERENCES "TeacherDemo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Exactly one owner (not modelled by Prisma; hand-added).
ALTER TABLE "Whiteboard" ADD CONSTRAINT "Whiteboard_owner_check" CHECK (("bookingId" IS NULL) <> ("teacherDemoId" IS NULL));
