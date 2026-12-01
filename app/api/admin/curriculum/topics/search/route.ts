import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { searchSyllabusTopics } from "@/lib/curriculum/syllabus";
import { topicSearchQuerySchema } from "@/lib/validation/curriculum";

/** Prerequisite picker: topics from any non-archived syllabus (often a lower class of the same board). */
export async function GET(request: NextRequest) {
  try {
    await requirePermission("curriculum.manage");
    const query = topicSearchQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    return NextResponse.json({ topics: await searchSyllabusTopics(query) });
  } catch (error) {
    return errorResponse(error);
  }
}
