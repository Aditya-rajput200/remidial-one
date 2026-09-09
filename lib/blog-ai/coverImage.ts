import "server-only";
import { put, del } from "@vercel/blob";
import { prisma } from "@/lib/db/prisma";
import { generateImage, buildCoverPrompt } from "@/lib/blog-ai/image";
import { resolveBusinessProfile } from "@/lib/blog-ai/businessProfile";
import { serializeDraft, type SerializedDraft } from "@/lib/blog-ai/serialize";

export type CoverResult =
  | { ok: true; draft: SerializedDraft }
  | { ok: false; error: string; code: string };

/**
 * Generates a cover image for a draft, uploads it to Vercel Blob, deletes any
 * previous one, and stores the URL + prompt on the draft. `promptOverride`
 * comes from the reviewer's editable prompt box.
 */
export async function generateAndStoreCover(draftId: string, promptOverride?: string): Promise<CoverResult> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return { ok: false, error: "Image storage isn't configured. Set BLOB_READ_WRITE_TOKEN.", code: "no_blob" };
  }

  const draft = await prisma.aiBlogDraft.findUnique({ where: { id: draftId } });
  if (!draft) return { ok: false, error: "Draft not found", code: "not_found" };

  const profile = resolveBusinessProfile(draft.businessContext as Record<string, string> | null);
  const prompt =
    promptOverride?.trim() ||
    draft.coverImagePrompt ||
    buildCoverPrompt({
      title: draft.title || draft.topic,
      primaryKeyword: draft.primaryKeyword,
      industry: profile.industry,
      city: profile.city,
    });

  const image = await generateImage(prompt);
  if (!image.ok) return { ok: false, error: image.message, code: image.code };

  const ext = image.contentType === "image/webp" ? "webp" : image.contentType === "image/jpeg" ? "jpg" : "png";
  let url: string;
  try {
    const blob = await put(`blog/ai/${draftId}-${Date.now()}.${ext}`, image.buffer, {
      access: "public",
      contentType: image.contentType,
      addRandomSuffix: true,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    url = blob.url;
  } catch (error) {
    return { ok: false, error: `Uploading the generated image failed: ${(error as Error).message}`, code: "upload_failed" };
  }

  // Best-effort cleanup of the previous blob (ours only — never a manually
  // set external URL).
  if (draft.coverImageUrl && draft.coverImageUrl.includes("/blog/ai/")) {
    await del(draft.coverImageUrl, { token: process.env.BLOB_READ_WRITE_TOKEN }).catch(() => {});
  }

  const updated = await prisma.aiBlogDraft.update({
    where: { id: draftId },
    data: { coverImageUrl: url, coverImagePrompt: prompt },
  });

  return { ok: true, draft: serializeDraft(updated) };
}

/**
 * Sets the cover to an already-uploaded image URL (from the manual upload
 * flow — the file goes to Vercel Blob via /api/admin/blog/upload first).
 * Deletes the previous AI-generated blob if we own it.
 */
export async function setCover(draftId: string, url: string): Promise<CoverResult> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "That doesn't look like a valid image URL.", code: "bad_url" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "The image URL must be https.", code: "bad_url" };
  }

  const draft = await prisma.aiBlogDraft.findUnique({ where: { id: draftId } });
  if (!draft) return { ok: false, error: "Draft not found", code: "not_found" };

  if (
    draft.coverImageUrl &&
    draft.coverImageUrl !== url &&
    draft.coverImageUrl.includes("/blog/ai/") &&
    process.env.BLOB_READ_WRITE_TOKEN
  ) {
    await del(draft.coverImageUrl, { token: process.env.BLOB_READ_WRITE_TOKEN }).catch(() => {});
  }

  const updated = await prisma.aiBlogDraft.update({
    where: { id: draftId },
    data: { coverImageUrl: url, coverImagePrompt: null },
  });
  return { ok: true, draft: serializeDraft(updated) };
}

/** Clears the cover image and deletes the blob if we own it. */
export async function clearCover(draftId: string): Promise<CoverResult> {
  const draft = await prisma.aiBlogDraft.findUnique({ where: { id: draftId } });
  if (!draft) return { ok: false, error: "Draft not found", code: "not_found" };

  if (draft.coverImageUrl?.includes("/blog/ai/") && process.env.BLOB_READ_WRITE_TOKEN) {
    await del(draft.coverImageUrl, { token: process.env.BLOB_READ_WRITE_TOKEN }).catch(() => {});
  }

  const updated = await prisma.aiBlogDraft.update({
    where: { id: draftId },
    data: { coverImageUrl: null },
  });
  return { ok: true, draft: serializeDraft(updated) };
}
