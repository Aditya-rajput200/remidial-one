import { NextRequest, NextResponse } from "next/server";
import { requireUser, userHasPermission } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import { errorResponse } from "@/lib/api/respond";
import { recommendTeachers } from "@/lib/matching/teachers";
import { matchQuerySchema } from "@/lib/validation/demos";

/**
 * Ranked teacher recommendations for a subject + class + preferred slots
 * (lib/matching/teachers.ts). Used by demo booking (demos.manage) and by
 * teacher assignment on a student's record (students.assign).
 *
 * GET /api/matching/teachers?subjectId=…&classLabel=…&slot=17:00-18:00&slot=…&durationMinutes=45&includeAll=1
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const [demos, assign] = await Promise.all([
      userHasPermission(user, "demos.manage"),
      userHasPermission(user, "students.assign"),
    ]);
    if (!demos && !assign) throw new ForbiddenError();

    const sp = request.nextUrl.searchParams;
    const query = matchQuerySchema.parse({
      subjectId: sp.get("subjectId") ?? "",
      classLabel: sp.get("classLabel") || undefined,
      slots: sp.getAll("slot").filter(Boolean),
      durationMinutes: sp.get("durationMinutes") ?? undefined,
    });
    const result = await recommendTeachers({
      subjectId: query.subjectId,
      classLabel: query.classLabel,
      preferredSlots: query.slots,
      durationMinutes: query.durationMinutes,
      includeAll: sp.get("includeAll") === "1",
    });
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
