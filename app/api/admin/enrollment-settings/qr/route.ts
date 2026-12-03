import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { appUrl } from "@/lib/email/app-url";

/**
 * QR code for brochures. It encodes the permanent enrollment URL
 * (/enroll?src=qr — the src tag only attributes the lead to the QR code), so
 * printed brochures never expire. SVG for print, PNG for quick sharing.
 */
export async function GET(request: NextRequest) {
  try {
    await requirePermission("leads.read");
    const url = appUrl("/enroll?src=qr");
    const format = request.nextUrl.searchParams.get("format") === "png" ? "png" : "svg";
    const opts = { errorCorrectionLevel: "M" as const, margin: 2, color: { dark: "#0a0a0a", light: "#ffffff" } };
    const download = request.nextUrl.searchParams.get("download") === "1";
    const disposition: Record<string, string> = download ? { "Content-Disposition": `attachment; filename="remedial-one-enroll-qr.${format}"` } : {};
    if (format === "png") {
      const png = await QRCode.toBuffer(url, { ...opts, type: "png", width: 1200 });
      return new NextResponse(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store", ...disposition } });
    }
    const svg = await QRCode.toString(url, { ...opts, type: "svg", width: 600 });
    return new NextResponse(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store", ...disposition } });
  } catch (error) {
    return errorResponse(error);
  }
}
