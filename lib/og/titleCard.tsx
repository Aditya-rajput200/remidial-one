import { ImageResponse } from "next/og";
import { SITE_NAME } from "@/lib/seo";

// Branded title card (dark, lime accent) used as the large preview image for
// pages without a photo: blog posts with no cover, /learn concept pages.
// Any size works; the title font scales with the height so 16:9, 4:3 and 1:1
// variants all read well in Google Discover.

export function brandTitleCard(input: {
  title: string;
  /** Pill in the top-right, e.g. the category or subject. */
  label?: string | null;
  /** Small grey line at the bottom, e.g. "remedial-one.in/blog". */
  footer: string;
  width: number;
  height: number;
  cacheControl: string;
}) {
  const { title, label, footer, width, height } = input;
  const fontSize = height >= 1100 ? 84 : height >= 850 ? 72 : 62;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0a0a0a", padding: "72px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{ display: "flex", width: "40px", height: "40px", borderRadius: "11px", background: "#c4ee40" }} />
          <div style={{ display: "flex", fontSize: "28px", fontWeight: 700, color: "#ffffff" }}>{SITE_NAME}</div>
          {label ? (
            <div style={{ display: "flex", marginLeft: "auto", padding: "8px 18px", borderRadius: "999px", border: "2px solid #2fb201", fontSize: "22px", color: "#c4ee40" }}>{label}</div>
          ) : null}
        </div>
        <div style={{ display: "flex", fontSize: `${fontSize}px`, fontWeight: 700, color: "#ffffff", lineHeight: 1.12, maxWidth: "1050px" }}>
          {title.length > 110 ? `${title.slice(0, 107)}…` : title}
        </div>
        <div style={{ display: "flex", fontSize: "24px", color: "#a3a3a3" }}>{footer}</div>
      </div>
    ),
    { width, height, headers: { "Cache-Control": input.cacheControl } },
  );
}
