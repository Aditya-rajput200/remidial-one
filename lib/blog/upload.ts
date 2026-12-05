import "server-only";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import sharp from "sharp";
import { MIN_COVER_WIDTH, coverTooSmallMessage } from "@/lib/blog/coverSize";

const ALLOWED_CONTENT_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB — generous for a blog cover/inline image

/**
 * Shared body of the blog image upload routes (admin CMS + writer studio).
 * The caller authorizes first and passes a path prefix for the blob name.
 */
export async function handleBlogImageUpload(request: Request, pathPrefix: string): Promise<NextResponse> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "Image upload isn't configured yet. Set BLOB_READ_WRITE_TOKEN." }, { status: 503 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "Malformed upload request" }, { status: 400 });
  }
  if (!ALLOWED_CONTENT_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Please upload a PNG, JPEG, or WebP image" }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Image is too large (5MB max)" }, { status: 400 });
  }

  // Covers (purpose=cover) must be wide enough for Google Discover's large
  // previews. Inline images and profile photos skip this check.
  let size: { width: number; height: number } | null = null;
  const bytes = Buffer.from(await file.arrayBuffer());
  try {
    const meta = await sharp(bytes).metadata();
    if (meta.width && meta.height) size = { width: meta.width, height: meta.height };
  } catch {
    return NextResponse.json({ error: "That file couldn't be read as an image" }, { status: 400 });
  }
  if (formData.get("purpose") === "cover" && size && size.width < MIN_COVER_WIDTH) {
    return NextResponse.json({ error: coverTooSmallMessage(size.width), code: "cover_too_small" }, { status: 400 });
  }

  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const blob = await put(`${pathPrefix}-${Date.now()}.${extension}`, bytes, {
    access: "public",
    contentType: file.type,
    addRandomSuffix: true,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });

  return NextResponse.json({ url: blob.url, ...(size ?? {}) });
}
