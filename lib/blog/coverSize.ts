// Cover-image size rules shared by the upload API (server) and the cover
// uploaders (client). Google Discover only shows large previews for images at
// least 1200px wide — see docs/seo/google-discover-plan.md (Phase 1).

export const MIN_COVER_WIDTH = 1200;

export function coverTooSmallMessage(width: number): string {
  return `This image is ${width}px wide. Covers must be at least ${MIN_COVER_WIDTH}px wide (1600×900 or larger works best) so Google Discover can show them.`;
}

/** Reads an image file's pixel size in the browser. Null if it can't be decoded. */
export async function readImageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}
