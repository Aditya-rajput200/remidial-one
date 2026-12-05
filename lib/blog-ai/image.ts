import "server-only";

/**
 * Provider-agnostic image generation for AI blog cover images. Talks to any
 * OpenAI-compatible `POST {base}/images/generations` endpoint — OpenAI,
 * Google's OpenAI-compat layer (Imagen), Fireworks, Together, etc. Configure
 * with BLOG_IMAGE_BASE_URL + BLOG_IMAGE_API_KEY + BLOG_IMAGE_MODEL.
 *
 * Best-effort: every failure returns a typed result, never throws. A missing
 * config returns `not_configured` so the pipeline just skips the cover image.
 */

const TIMEOUT_MS = 90_000;

export type ImageOk = { ok: true; buffer: Buffer; contentType: string };
export type ImageError = {
  ok: false;
  code: "not_configured" | "timeout" | "rate_limited" | "upstream_error" | "network_error" | "no_image";
  message: string;
};
export type ImageResult = ImageOk | ImageError;

function baseUrl(): string | undefined {
  return process.env.BLOG_IMAGE_BASE_URL?.replace(/\/+$/, "") || undefined;
}
function apiKey(): string | undefined {
  return process.env.BLOG_IMAGE_API_KEY || undefined;
}
export function imageModelName(): string {
  return process.env.BLOG_IMAGE_MODEL || "gpt-image-1";
}
export function imageSize(): string {
  return process.env.BLOG_IMAGE_SIZE || "1536x1024"; // ~3:2, good for a 16:9-ish hero crop
}

export function imageGenConfigured(): boolean {
  return Boolean(baseUrl() && apiKey());
}

/**
 * Generates one image from `prompt`. Returns raw bytes (PNG) ready to upload
 * to blob storage.
 */
export async function generateImage(prompt: string): Promise<ImageResult> {
  const base = baseUrl();
  const key = apiKey();
  if (!base || !key) {
    return {
      ok: false,
      code: "not_configured",
      message: "Image generation is not configured. Set BLOG_IMAGE_BASE_URL, BLOG_IMAGE_API_KEY and BLOG_IMAGE_MODEL.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${base}/images/generations`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        model: imageModelName(),
        prompt,
        n: 1,
        size: imageSize(),
        response_format: "b64_json",
      }),
      signal: controller.signal,
    });

    if (response.status === 429) {
      return { ok: false, code: "rate_limited", message: "The image provider is rate-limiting requests. Try again shortly." };
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return {
        ok: false,
        code: "upstream_error",
        message: `The image provider returned ${response.status}.${detail ? ` ${detail.slice(0, 300)}` : ""}`,
      };
    }

    const json = (await response.json()) as {
      data?: { b64_json?: string; url?: string }[];
    };
    const first = json.data?.[0];

    if (first?.b64_json) {
      return { ok: true, buffer: Buffer.from(first.b64_json, "base64"), contentType: "image/png" };
    }
    if (first?.url) {
      // Some providers only return a URL — fetch the bytes so everything
      // downstream (blob upload) is uniform.
      const imgRes = await fetch(first.url, { signal: controller.signal });
      if (!imgRes.ok) return { ok: false, code: "no_image", message: "The generated image URL could not be downloaded." };
      const contentType = imgRes.headers.get("content-type") || "image/png";
      return { ok: true, buffer: Buffer.from(await imgRes.arrayBuffer()), contentType };
    }
    return { ok: false, code: "no_image", message: "The image provider returned no image data." };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return { ok: false, code: "timeout", message: `Image generation timed out after ${TIMEOUT_MS / 1000}s.` };
    }
    return { ok: false, code: "network_error", message: "Network error contacting the image provider." };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A sensible default image prompt for a blog cover: clean editorial
 * illustration, on-topic, brand-neutral, and — critically — no text (models
 * render garbled words). The reviewer can edit this before generating.
 */
export function buildCoverPrompt(input: {
  title: string;
  primaryKeyword: string;
  industry: string;
  city: string;
}): string {
  // Tuned for Google Discover: Discover favours real-looking, high-resolution
  // photos of people and scenes, and demotes text-heavy or logo images. The
  // subject sits in the centre so the 16:9, 4:3 and 1:1 crops served by
  // /og/blog/[slug]/[ratio] all keep it in frame.
  return [
    `Editorial photograph for a blog article titled "${input.title}".`,
    `Theme: ${input.primaryKeyword}, in the context of ${input.industry}.`,
    `Setting: ${input.city || "India"}${/india/i.test(input.city) ? "" : ", India"}.`,
    "Show a natural, candid scene, e.g. an Indian student studying at home or a parent and child working through a lesson,",
    "warm natural light, shallow depth of field, authentic everyday setting, realistic skin tones, calm and hopeful mood.",
    "Main subject centred with space around it so the image can be cropped to wide, 4:3 or square.",
    "Absolutely no text, no words, no letters, no numbers, no logos, no watermarks, no borders.",
    "High resolution, sharp focus, wide landscape composition.",
  ].join(" ");
}
