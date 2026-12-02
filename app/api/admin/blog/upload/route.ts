import { NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { handleBlogImageUpload } from "@/lib/blog/upload";

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("cms.update");
    return await handleBlogImageUpload(request, `blog/${user.id}`);
  } catch (error) {
    return errorResponse(error);
  }
}
