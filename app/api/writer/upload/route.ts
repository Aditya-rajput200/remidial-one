import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { requireWriterUser } from "@/lib/writers/auth";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { handleBlogImageUpload } from "@/lib/blog/upload";

// Writer-studio uploads: cover/inline images (approved writers) and the
// profile photo, which an applicant needs before approval — so any signed-in
// user may upload, rate-limited.
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireWriterUser();
    if (!checkRateLimit(`writer-upload:${user.id}`, 40, 60 * 60 * 1000)) throw new RateLimitedError();
    return await handleBlogImageUpload(request, `blog/writers/${user.id}`);
  } catch (error) {
    return errorResponse(error);
  }
}
