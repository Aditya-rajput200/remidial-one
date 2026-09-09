import { indexNowKey } from "@/lib/blog-ai/indexnow";

// IndexNow key verification file. Served at /indexnow-key.txt and referenced
// as `keyLocation` in the ping payload (lib/blog-ai/indexnow.ts) so we don't
// need a `/<key>.txt` catch-all route. Returns 404 until INDEXNOW_KEY is set.
export const dynamic = "force-dynamic";

export function GET() {
  const key = indexNowKey();
  if (!key) {
    return new Response("IndexNow key not configured", { status: 404 });
  }
  return new Response(key, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
