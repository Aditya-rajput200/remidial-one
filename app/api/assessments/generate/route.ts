import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { generateDraftForMentor } from "@/lib/assessment/generate/generate";
import { generateRequestSchema } from "@/lib/assessment/generate/blueprint";

const bodySchema = z.object({
  syllabusId: z.string().min(1),
  title: z.string().trim().max(200).optional(),
  // Mastery-driven kinds (diagnostic/remedial/revision) are per-student and self-serve only.
  request: generateRequestSchema.refine((r) => ["CHAPTER", "FULL_SYLLABUS", "CUSTOM", "EXAM_READINESS"].includes(r.kind), {
    message: "Mentors can generate chapter, full-syllabus, custom or exam-readiness tests",
    path: ["kind"],
  }),
});

/**
 * Mentor: build a DRAFT test from a published syllabus with the same
 * deterministic selector students use (reviewed questions only, reasons
 * recorded). The mentor then edits/assigns/publishes it in the builder.
 */
export async function POST(request: Request) {
  try {
    const user = await requireRole("MENTOR", "ADMIN", "SUPER_ADMIN");
    const body = bodySchema.parse(await request.json());
    return NextResponse.json(await generateDraftForMentor(user, { ...body.request, syllabusId: body.syllabusId, title: body.title }), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
