import { ImageResponse } from "next/og";
import { SITE_NAME } from "@/lib/seo";
import { getServicePage, servicePages } from "@/lib/content/onlineTuition";
import { getCityPage, cityPages } from "@/lib/content/cities";
import { cityDepth, depthCharts, getDepth } from "@/lib/content/depth";

// GET /og/tuition/{slug} — page-specific 1200x630 social card for every
// /online-tuition/{slug} page:
// the page's H1 plus one real data visual — a mini CBSE marks chart for pages
// that chart a paper, or the local exam path for city pages. Used as og:image,
// twitter:image and the WebPage primaryImageOfPage in the page's JSON-LD.
//
// A plain route handler (not the opengraph-image file convention) because the
// page lives inside the (marketing) route group, which makes Next append a hash
// to file-convention image URLs; this gives one stable, linkable URL.

const size = { width: 1200, height: 630 };

export function generateStaticParams() {
  return [...servicePages.map((p) => ({ slug: p.slug })), ...cityPages.map((c) => ({ slug: c.slug }))];
}

export async function GET(_req: Request, ctx: RouteContext<"/og/tuition/[slug]">) {
  const { slug } = await ctx.params;
  if (!getServicePage(slug) && !getCityPage(slug)) return new Response("Not found", { status: 404 });
  const service = getServicePage(slug);
  const city = getCityPage(slug);
  const title = service?.h1 ?? city?.h1 ?? "Online Tuition, 1-to-1";
  const depth = service ? getDepth(slug) : undefined;
  const chart = depth ? depthCharts(depth)[0] : undefined;
  const path = city ? cityDepth[city.slug]?.examPath : undefined;
  const max = chart ? Math.max(...chart.weightage.map((w) => w.marks)) : 1;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0a0a0a", padding: "64px 72px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{ display: "flex", width: "36px", height: "36px", borderRadius: "10px", background: "#c4ee40" }} />
          <div style={{ display: "flex", fontSize: "26px", fontWeight: 700, color: "#ffffff" }}>{SITE_NAME}</div>
          <div style={{ display: "flex", marginLeft: "auto", fontSize: "22px", color: "#a3a3a3" }}>
            {city ? `Online tuition · ${city.name}` : chart ? `CBSE ${chart.session}` : "Online tuition"}
          </div>
        </div>

        <div style={{ display: "flex", fontSize: "64px", fontWeight: 700, color: "#ffffff", lineHeight: 1.1, maxWidth: "1000px" }}>{title}</div>

        {chart ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", fontSize: "22px", color: "#c4ee40" }}>
              {`Class ${chart.classN} ${chart.subjectName}: marks by unit (of ${chart.theory})`}
            </div>
            {chart.weightage.slice(0, 5).map((w) => (
              <div key={w.label} style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                <div style={{ display: "flex", width: "330px", fontSize: "20px", color: "#e5e5e5" }}>{w.label.length > 30 ? `${w.label.slice(0, 29)}…` : w.label}</div>
                <div style={{ display: "flex", height: "16px", width: `${(w.marks / max) * 560}px`, background: "#2fb201", borderRadius: "0 4px 4px 0" }} />
                <div style={{ display: "flex", fontSize: "20px", color: "#ffffff", fontWeight: 700 }}>{w.marks}</div>
              </div>
            ))}
          </div>
        ) : path ? (
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            {path.map((step, i) => (
              <div key={step} style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                <div style={{ display: "flex", padding: "14px 20px", borderRadius: "14px", border: "2px solid #2fb201", color: "#ffffff", fontSize: "22px", maxWidth: "330px" }}>{step}</div>
                {i < path.length - 1 ? <div style={{ display: "flex", color: "#c4ee40", fontSize: "30px" }}>→</div> : null}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: "28px", color: "#d4d4d4" }}>One student. One mentor. A plan built from a learning-gap assessment.</div>
        )}
      </div>
    ),
    { ...size, headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" } },
  );
}
