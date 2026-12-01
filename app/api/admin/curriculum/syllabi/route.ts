import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { createSyllabus, listSyllabi } from "@/lib/curriculum/syllabus";
import { syllabusCreateSchema, syllabusListQuerySchema } from "@/lib/validation/curriculum";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("curriculum.manage");
    const query = syllabusListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    return NextResponse.json({ syllabi: await listSyllabi(query) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("curriculum.manage");
    const body = syllabusCreateSchema.parse(await request.json());
    return NextResponse.json({ syllabus: await createSyllabus(body, actor) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
