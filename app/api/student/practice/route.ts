import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { generateForStudent } from "@/lib/assessment/generate/generate";
import { generateRequestSchema } from "@/lib/assessment/generate/blueprint";

/**
 * Self-serve practice / chapter / full-syllabus / custom set. The scope is
 * the caller's own academic profile — chapter and topic ids outside it are
 * rejected. Returns the started attempt to open in the player.
 */
export async function POST(request: Request) {
  try {
    const user = await requireRole("STUDENT");
    const body = generateRequestSchema.parse(await request.json());
    return NextResponse.json(await generateForStudent(user.id, body), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
