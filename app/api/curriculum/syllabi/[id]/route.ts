import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { getSyllabusTree } from "@/lib/curriculum/syllabus";
import { CurriculumNotFoundError, withCurriculumStorage } from "@/lib/curriculum/errors";

/**
 * Read-only syllabus tree for any signed-in user (the syllabus explorer). A
 * published syllabus is public curriculum information; drafts and archived
 * versions are only visible to curriculum.manage holders. Contains no
 * question content — only chapter/topic/objective structure and counts.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const syllabus = await withCurriculumStorage(() => prisma.syllabus.findUnique({ where: { id }, select: { status: true } }));
    if (!syllabus) throw new CurriculumNotFoundError("Syllabus not found");
    if (syllabus.status !== "ACTIVE" && !(await userHasPermission(user, "curriculum.manage"))) {
      throw new CurriculumNotFoundError("Syllabus not found");
    }
    const tree = await getSyllabusTree(id);
    // Misconceptions are authoring metadata for question writers, not student-facing.
    const withoutMisconceptions = <T extends { misconceptions: unknown }>(topic: T): Omit<T, "misconceptions"> => {
      const copy: Partial<T> = { ...topic };
      delete copy.misconceptions;
      return copy as Omit<T, "misconceptions">;
    };
    return NextResponse.json({
      syllabus: tree.syllabus,
      chapters: tree.chapters.map((c) => ({
        ...c,
        topics: c.topics.map((t) => ({ ...withoutMisconceptions(t), subtopics: t.subtopics.map(withoutMisconceptions) })),
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
