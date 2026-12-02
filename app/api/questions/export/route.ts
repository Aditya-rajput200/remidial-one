import { NextRequest } from "next/server";
import { z } from "zod";
import { requireRole, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { exportQuestionsCsv } from "@/lib/questionbank/importExport";

const querySchema = z.object({
  subjectId: z.string().min(1).optional(),
  chapterId: z.string().min(1).optional(),
  topicId: z.string().min(1).optional(),
  scope: z.enum(["mine", "all"]).default("mine"),
});

/** CSV export (answer keys included — teacher-only). "all" needs assessments.read. */
export async function GET(request: NextRequest) {
  try {
    const user = await requireRole("MENTOR", "CONTENT_MANAGER", "ADMIN", "SUPER_ADMIN");
    const query = querySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    const all = query.scope === "all" && (await userHasPermission(user, "assessments.read"));
    const csv = await exportQuestionsCsv({
      ...(all ? {} : { createdById: user.id }),
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.chapterId ? { chapterId: query.chapterId } : {}),
      ...(query.topicId ? { topicId: query.topicId } : {}),
    });
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="question-bank-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
