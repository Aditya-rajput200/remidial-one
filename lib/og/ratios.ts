// Fixed preview-image sizes. Google recommends Article images in 16:9, 4:3 and
// 1:1, each ≥1200px wide, for Discover and rich results. Routes under app/og/
// always output exactly these sizes, so og:image width/height are known.

export const OG_RATIOS = {
  "16x9": { width: 1200, height: 675 },
  "4x3": { width: 1200, height: 900 },
  "1x1": { width: 1200, height: 1200 },
} as const;

export type OgRatio = keyof typeof OG_RATIOS;

export const OG_RATIO_KEYS = Object.keys(OG_RATIOS) as OgRatio[];

export function isOgRatio(value: string): value is OgRatio {
  return Object.hasOwn(OG_RATIOS, value);
}
