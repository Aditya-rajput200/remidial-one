import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, userHasPermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { toCsv } from "@/lib/questionbank/csv";
import { SYLLABUS_CSV_COLUMNS, normalizeSyllabus, syllabusToCsvRows } from "@/lib/curriculum/syllabusFile";
import { exportSyllabi } from "@/lib/curriculum/syllabusImport";

const querySchema = z.object({
  format: z.enum(["json", "csv"]).default("json"),
  boardId: z.string().min(1).optional(),
  classLevel: z.coerce.number().int().min(3).max(12).optional(),
  subjectId: z.string().min(1).optional(),
  academicYearId: z.string().min(1).optional(),
  /** "published" for everyone; "all" (drafts + published) needs curriculum.manage. */
  status: z.enum(["published", "all"]).default("published"),
  download: z.coerce.boolean().default(false),
});

/**
 * Pull every syllabus, grouped board → class → subject → chapter → topic →
 * subtopic (+ learning objectives), as JSON (the same format the importer
 * reads) or a flat CSV. Signed-in users get published syllabi; curriculum
 * managers can include drafts.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const q = querySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    const includeDrafts = q.status === "all" && (await userHasPermission(user, "curriculum.manage"));
    const files = await exportSyllabi({
      boardId: q.boardId,
      classLevel: q.classLevel,
      subjectId: q.subjectId,
      academicYearId: q.academicYearId,
      statuses: includeDrafts ? ["DRAFT", "ACTIVE"] : ["ACTIVE"],
    });
    const stamp = new Date().toISOString().slice(0, 10);

    if (q.format === "csv") {
      const rows: string[][] = [[...SYLLABUS_CSV_COLUMNS]];
      for (const f of files) for (const s of f.syllabi) rows.push(...syllabusToCsvRows(f.board, f.academicYear, normalizeSyllabus(s).syllabus));
      return new Response(toCsv(rows), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="syllabi-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return NextResponse.json(
      { generatedAt: new Date().toISOString(), includesDrafts: includeDrafts, files },
      q.download ? { headers: { "Content-Disposition": `attachment; filename="syllabi-${stamp}.json"`, "Cache-Control": "no-store" } } : undefined,
    );
  } catch (error) {
    return errorResponse(error);
  }
}
