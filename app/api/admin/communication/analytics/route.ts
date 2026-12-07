import { NextRequest, NextResponse } from "next/server";
import { requireCommRead } from "@/lib/communication/access.server";
import { commErrorResponse } from "@/lib/communication/errors";
import { emailAnalytics } from "@/lib/communication/analytics.server";

/** ?from=YYYY-MM-DD&to=YYYY-MM-DD&audience=&source=campaign|automation */
export async function GET(request: NextRequest) {
  try {
    await requireCommRead();
    const sp = request.nextUrl.searchParams;
    const to = sp.get("to") ? new Date(`${sp.get("to")}T00:00:00+05:30`) : new Date();
    const toExclusive = new Date(to.getTime() + (sp.get("to") ? 86_400_000 : 0));
    const from = sp.get("from") ? new Date(`${sp.get("from")}T00:00:00+05:30`) : new Date(Date.now() - 30 * 86_400_000);
    const source = sp.get("source");
    return NextResponse.json(
      await emailAnalytics({
        from,
        to: toExclusive,
        audience: sp.get("audience") || null,
        source: source === "campaign" || source === "automation" ? source : null,
      }),
    );
  } catch (error) {
    return commErrorResponse(error);
  }
}
