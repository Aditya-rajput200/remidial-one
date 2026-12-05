import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (name: string) => ({ url: `https://x.public.blob.vercel-storage.com/${name}` })),
}));

import { put } from "@vercel/blob";
import { handleBlogImageUpload } from "@/lib/blog/upload";

async function png(width: number, height: number): Promise<Blob> {
  const buf = await sharp({ create: { width, height, channels: 3, background: "#2fb201" } }).png().toBuffer();
  return new Blob([new Uint8Array(buf)], { type: "image/png" });
}

async function upload(file: Blob, purpose?: string) {
  const form = new FormData();
  form.append("file", file);
  if (purpose) form.append("purpose", purpose);
  const res = await handleBlogImageUpload(new Request("http://test/upload", { method: "POST", body: form }), "blog/test");
  return { status: res.status, body: await res.json() };
}

describe("handleBlogImageUpload — Discover cover gate", () => {
  beforeEach(() => {
    process.env.BLOB_READ_WRITE_TOKEN = "test-token";
    vi.mocked(put).mockClear();
  });

  it("rejects a cover narrower than 1200px without uploading", async () => {
    const { status, body } = await upload(await png(800, 450), "cover");
    expect(status).toBe(400);
    expect(body.code).toBe("cover_too_small");
    expect(put).not.toHaveBeenCalled();
  });

  it("accepts a 1200px-wide cover and returns its size", async () => {
    const { status, body } = await upload(await png(1200, 675), "cover");
    expect(status).toBe(200);
    expect(body).toMatchObject({ width: 1200, height: 675 });
    expect(put).toHaveBeenCalledOnce();
  });

  it("does not size-gate inline images or profile photos", async () => {
    const { status } = await upload(await png(400, 400));
    expect(status).toBe(200);
  });

  it("rejects a file that isn't really an image", async () => {
    const { status } = await upload(new Blob(["not an image"], { type: "image/png" }), "cover");
    expect(status).toBe(400);
  });
});
