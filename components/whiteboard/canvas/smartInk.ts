/**
 * Smart ink — runs once when a pen stroke is lifted.
 *
 *  1. Shape snapping (pen only, larger strokes only): a stroke that is
 *     clearly a straight line, circle/oval, rectangle or triangle is replaced
 *     with a clean version of that shape. Small strokes (letters, digits,
 *     symbols) are never snapped, so an "o" stays an "o" and never becomes
 *     a perfect circle.
 *  2. Smoothing (everything else): hand jitter is averaged out, redundant
 *     points dropped, and the stroke drawn as a smooth curve — handwriting
 *     keeps its shape, just without the rough, shaky edges.
 *
 * All maths is in world coordinates; thresholds that should feel the same at
 * any zoom are given in screen pixels and divided by the zoom.
 */

type Pt = { x: number; y: number };

export type InkResult =
  | { kind: "path"; points: number[]; tension: number }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "rect"; x: number; y: number; width: number; height: number };

/** Strokes smaller than this (screen px, bounding-box diagonal) are never snapped — protects handwriting. */
const MIN_SNAP_SIZE_PX = 70;
/** A stroke is "straight" when no point strays further than this (÷ its length) from the start→end line… */
const LINE_MAX_DEVIATION = 0.07;
/** …and the average point stays this close. */
const LINE_MEAN_DEVIATION = 0.025;
/** Gap between the ends (÷ size) below which a stroke is "closed". */
const CLOSED_GAP_RATIO = 0.22;
/** Mean deviation from a perfect ellipse (normalised radius) still accepted. */
const ELLIPSE_TOLERANCE = 0.1;
/** Mean distance from the fitted polygon (÷ size) still accepted for rect/triangle. */
const POLYGON_TOLERANCE = 0.05;
/** How close to horizontal/vertical (degrees) a 4-sided shape's edges must be to become a rectangle. */
const AXIS_TOLERANCE_DEG = 14;
/** Smoothing: points within this many screen px of the simplified curve are dropped. */
const SIMPLIFY_PX = 0.6;
/** Konva tension for smoothed handwriting (0 = straight segments, ~0.5 = very round). */
const SMOOTH_TENSION = 0.4;

export function beautifyStroke(flat: number[], opts: { scale: number; snapShapes: boolean }): InkResult {
  const raw = dedupe(toPoints(flat));
  if (raw.length < 3) return { kind: "path", points: flat, tension: 0 };

  const scale = opts.scale > 0 ? opts.scale : 1;
  const box = boundsOf(raw);
  const size = Math.hypot(box.width, box.height);

  if (opts.snapShapes && size * scale >= MIN_SNAP_SIZE_PX) {
    const shape = recogniseShape(raw, box, size);
    if (shape) return shape;
  }

  return smooth(raw, scale);
}

// ---------------------------------------------------------------------------
// Shape recognition

function recogniseShape(pts: Pt[], box: Box, size: number): InkResult | null {
  const length = pathLength(pts);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const gap = dist(first, last);

  // Straight line: every point hugs the start→end chord, and the ink went
  // one way (no doubling back along the same line).
  if (gap > size * 0.9) {
    let maxDev = 0;
    let sumDev = 0;
    for (const p of pts) {
      const d = distToSegment(p, first, last);
      maxDev = Math.max(maxDev, d);
      sumDev += d;
    }
    if (maxDev / gap <= LINE_MAX_DEVIATION && sumDev / pts.length / gap <= LINE_MEAN_DEVIATION && length < gap * 1.25) {
      return { kind: "line", x1: first.x, y1: first.y, x2: last.x, y2: last.y };
    }
  }

  const closed = gap <= size * CLOSED_GAP_RATIO && length > size * 1.6;
  if (!closed) return null;

  // Circle / oval: every point sits near the ellipse inscribed in the box.
  if (box.width > 0 && box.height > 0) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const rx = box.width / 2;
    const ry = box.height / 2;
    let deviation = 0;
    for (const p of pts) deviation += Math.abs(Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) - 1);
    if (deviation / pts.length <= ELLIPSE_TOLERANCE) {
      // A near-round oval is almost always meant as a circle.
      const aspect = Math.min(rx, ry) / Math.max(rx, ry);
      const r = (rx + ry) / 2;
      return { kind: "path", points: ellipsePoints(cx, cy, aspect > 0.85 ? r : rx, aspect > 0.85 ? r : ry), tension: 0 };
    }
  }

  // Polygon: simplify the loop to its corners.
  const loop = [...pts, first];
  let corners = rdp(loop, size * 0.08);
  if (corners.length > 2 && dist(corners[0], corners[corners.length - 1]) < size * CLOSED_GAP_RATIO) {
    corners = corners.slice(0, -1); // drop the closing duplicate
  }
  corners = mergeClose(corners, size * 0.12);
  if (corners.length !== 3 && corners.length !== 4) return null;
  if (meanDistanceToPolygon(pts, corners) / size > POLYGON_TOLERANCE) return null;

  if (corners.length === 4 && isAxisAligned(corners)) {
    return { kind: "rect", x: box.x, y: box.y, width: box.width, height: box.height };
  }
  // Triangle, or a tilted four-sided shape: clean straight edges, same corners.
  const outline = corners.flatMap((p) => [p.x, p.y]);
  outline.push(corners[0].x, corners[0].y);
  return { kind: "path", points: outline, tension: 0 };
}

function isAxisAligned(corners: Pt[]): boolean {
  for (let i = 0; i < corners.length; i += 1) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    const angle = (Math.abs(Math.atan2(b.y - a.y, b.x - a.x)) * 180) / Math.PI; // 0..180
    const offAxis = Math.min(angle % 90, 90 - (angle % 90));
    if (offAxis > AXIS_TOLERANCE_DEG) return false;
  }
  return true;
}

function ellipsePoints(cx: number, cy: number, rx: number, ry: number): number[] {
  const steps = 72;
  const out: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    out.push(cx + rx * Math.cos(t), cy + ry * Math.sin(t));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Smoothing

function smooth(pts: Pt[], scale: number): InkResult {
  // Weighted moving average (1-2-3-2-1) — kills tremor, keeps the ends put.
  const weights = [1, 2, 3, 2, 1];
  const half = 2;
  const averaged = pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p;
    let sx = 0;
    let sy = 0;
    let sw = 0;
    for (let k = -half; k <= half; k += 1) {
      const q = pts[i + k];
      if (!q) continue;
      const w = weights[k + half];
      sx += q.x * w;
      sy += q.y * w;
      sw += w;
    }
    return { x: sx / sw, y: sy / sw };
  });

  const simplified = rdp(averaged, SIMPLIFY_PX / scale);
  return {
    kind: "path",
    points: simplified.flatMap((p) => [p.x, p.y]),
    // Curves need at least 3 points; 2 points is just a dot/dash.
    tension: simplified.length >= 3 ? SMOOTH_TENSION : 0,
  };
}

// ---------------------------------------------------------------------------
// Geometry helpers

type Box = { x: number; y: number; width: number; height: number };

function toPoints(flat: number[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push({ x: flat[i], y: flat[i + 1] });
  return out;
}

function dedupe(pts: Pt[]): Pt[] {
  return pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
}

function boundsOf(pts: Pt[]): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pathLength(pts: Pt[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) total += dist(pts[i - 1], pts[i]);
  return total || 1;
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Ramer–Douglas–Peucker simplification (iterative, no recursion depth limits). */
function rdp(pts: Pt[], epsilon: number): Pt[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop() as [number, number];
    let maxD = 0;
    let index = -1;
    for (let i = start + 1; i < end; i += 1) {
      const d = distToSegment(pts[i], pts[start], pts[end]);
      if (d > maxD) {
        maxD = d;
        index = i;
      }
    }
    if (index !== -1 && maxD > epsilon) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Collapses corners closer than `minGap` (a wobble near a corner counts once). */
function mergeClose(corners: Pt[], minGap: number): Pt[] {
  const out: Pt[] = [];
  for (const p of corners) {
    if (out.length && dist(out[out.length - 1], p) < minGap) continue;
    out.push(p);
  }
  if (out.length > 2 && dist(out[0], out[out.length - 1]) < minGap) out.pop();
  return out;
}

function meanDistanceToPolygon(pts: Pt[], corners: Pt[]): number {
  let total = 0;
  for (const p of pts) {
    let best = Infinity;
    for (let i = 0; i < corners.length; i += 1) {
      best = Math.min(best, distToSegment(p, corners[i], corners[(i + 1) % corners.length]));
    }
    total += best;
  }
  return total / pts.length;
}
