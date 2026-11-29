import { indexNowKey } from "@/lib/blog-ai/indexnow";

// IndexNow key verification file. Served at /indexnow-key.txt and referenced
// as `keyLocation` in the ping payload (lib/blog-ai/indexnow.ts) so we don't
// need a `/<key>.txt` catch-all route.
export const dynamic = "force-dynamic";

export function GET() {
  const key = indexNowKey();
  return new Response(key, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
