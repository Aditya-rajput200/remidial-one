import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { listSyllabi } from "@/lib/curriculum/syllabus";

const querySchema = z.object({
  subjectId: z.string().min(1).optional(),
  boardId: z.string().min(1).optional(),
  classLevel: z.coerce.number().int().min(3).max(12).optional(),
});

/**
 * Syllabus picker for question authors and the syllabus explorer: published
 * (ACTIVE) syllabi for anyone signed in; curriculum.manage holders also see
 * drafts, so content can be written before a syllabus goes live.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const query = querySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    const canSeeDrafts = await userHasPermission(user, "curriculum.manage");
    const rows = await listSyllabi(query);
    return NextResponse.json({
      syllabi: rows
        .filter((s) => s.status === "ACTIVE" || (canSeeDrafts && s.status === "DRAFT"))
        .map((s) => ({ id: s.id, label: s.label, status: s.status, classLevel: s.classLevel, board: s.board, subject: s.subject, academicYear: s.academicYear })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
