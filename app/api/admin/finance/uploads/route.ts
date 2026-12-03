import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { financeRoute } from "@/lib/finance/route";
import { FinanceValidationError } from "@/lib/finance/errors";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, { ext: string; magic: number[] }> = {
  "application/pdf": { ext: "pdf", magic: [0x25, 0x50, 0x44, 0x46] },
  "image/png": { ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  "image/jpeg": { ext: "jpg", magic: [0xff, 0xd8, 0xff] },
  "image/webp": { ext: "webp", magic: [0x52, 0x49, 0x46, 0x46] },
};

/** Receipt / invoice upload for an expense. Type is checked by magic bytes, not just the header. */
export const POST = financeRoute(
  "finance.manage",
  async ({ user, request }) => {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json({ error: "File upload isn't configured yet. Set BLOB_READ_WRITE_TOKEN." }, { status: 503 });
    }
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) throw new FinanceValidationError("Attach a file.");
    const spec = TYPES[file.type];
    if (!spec) throw new FinanceValidationError("Upload a PDF, PNG, JPEG or WebP file.");
    if (file.size > MAX_BYTES) throw new FinanceValidationError("File is too large (10 MB max).");
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    if (!spec.magic.every((b, i) => head[i] === b)) throw new FinanceValidationError("The file content doesn't match its type.");
    const blob = await put(`finance/receipts/${user.id}-${Date.now()}.${spec.ext}`, file, {
      access: "public",
      contentType: file.type,
      addRandomSuffix: true,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    return { url: blob.url };
  },
  { limit: 30 },
);
