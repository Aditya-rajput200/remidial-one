import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { parseCsv } from "@/lib/questionbank/csv";
import { syllabusCsvToFiles } from "@/lib/curriculum/syllabusFile";
import { importSyllabi } from "@/lib/curriculum/syllabusImport";

const bodySchema = z
  .object({
    /** One or more JSON syllabus files (lib/curriculum/syllabusFile.ts). */
    files: z.array(z.unknown()).max(50).optional(),
    /** …or a flat CSV. */
    csv: z.string().max(5_000_000).optional(),
    commit: z.boolean().default(false),
    createSubjects: z.boolean().default(false),
  })
  .refine((b) => (b.files?.length ?? 0) > 0 || Boolean(b.csv), { message: "Send JSON files or a CSV" });

/**
 * Bulk syllabus import. `commit: false` (default) is a dry run returning the
 * plan per board/class/subject (create / replace draft / new version / error);
 * `commit: true` writes it — always as DRAFTs, never touching published ones.
 */
export async function POST(request: Request) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const body = bodySchema.parse(await request.json());
    if (body.commit && !checkRateLimit(`syllabus-import:${actor.id}`, 20, 60 * 60 * 1000)) throw new RateLimitedError();

    const files: unknown[] = [...(body.files ?? [])];
    const csvErrors: string[] = [];
    if (body.csv) {
      const { files: fromCsv, errors } = syllabusCsvToFiles(parseCsv(body.csv));
      files.push(...fromCsv);
      csvErrors.push(...errors);
    }
    if (csvErrors.length) return NextResponse.json({ planned: [], warnings: [], errors: csvErrors, committed: false });
    return NextResponse.json(await importSyllabi(files, actor, { commit: body.commit, createSubjects: body.createSubjects }));
  } catch (error) {
    return errorResponse(error);
  }
}
