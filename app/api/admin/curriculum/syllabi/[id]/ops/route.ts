import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { applySyllabusOp } from "@/lib/curriculum/syllabus";
import { syllabusOpSchema } from "@/lib/validation/curriculum";

/**
 * Every tree edit (chapters, topics/subtopics, objectives, misconceptions,
 * prerequisites) is one discriminated `op`, so syllabus membership and the
 * DRAFT / ACTIVE / ARCHIVED edit rules are enforced in exactly one place —
 * applySyllabusOp (lib/curriculum/syllabus.ts) + lib/curriculum/policy.ts.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const { id } = await params;
    const op = syllabusOpSchema.parse(await request.json());
    return NextResponse.json({ result: await applySyllabusOp(id, op, actor) });
  } catch (error) {
    return errorResponse(error);
  }
}
