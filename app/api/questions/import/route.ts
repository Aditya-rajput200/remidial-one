import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { importQuestionsCsv } from "@/lib/questionbank/importExport";

const bodySchema = z.object({
  csv: z.string().min(1).max(2_000_000),
  commit: z.boolean().default(false),
  subjectId: z.string().min(1).optional().nullable(),
  chapterId: z.string().min(1).optional().nullable(),
  topicId: z.string().min(1).optional().nullable(),
});

/**
 * Bulk CSV import into the caller's own bank. `commit: false` (default) is a
 * dry run that reports per-row errors and duplicates; `commit: true` creates
 * the clean rows as DRAFT, unreviewed questions. Format: lib/questionbank/csv.ts.
 */
export async function POST(request: Request) {
  try {
    const user = await requireRole("MENTOR", "CONTENT_MANAGER", "ADMIN", "SUPER_ADMIN");
    const body = bodySchema.parse(await request.json());
    if (body.commit && !checkRateLimit(`question-import:${user.id}`, 10, 60 * 60 * 1000)) throw new RateLimitedError();
    const result = await importQuestionsCsv(body.csv, { subjectId: body.subjectId, chapterId: body.chapterId, topicId: body.topicId }, user, body.commit);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
