import type { WhiteboardObjectRecord } from "../state/undoRedoStack";
import { getObjectBounds } from "./bounds";

/**
 * Eraser hit-testing in world coordinates. The eraser is a circle of
 * `radius` swept from A to B (one pointer-move step), so a fast swipe still
 * erases everything it passed over — not just what was under the samples.
 *
 * Geometry, not Konva's hit canvas: works the same for thin strokes, smoothed
 * (tension) strokes and shapes, and needs no rendered frame.
 */

type Pt = { x: number; y: number };

/** Does the eraser stroke A→B (radius r) touch this object? `images` lets taps erase images; swipes never do. */
export function eraserHits(object: WhiteboardObjectRecord, a: Pt, b: Pt, radius: number, opts: { images: boolean }): boolean {
  if (object.type === "IMAGE" && !opts.images) return false;

  const stroke = ((object.data.strokeWidth as number) ?? 0) / 2;
  const reach = radius + stroke;

  // Cheap reject: the eraser path's box vs the object's box.
  const box = getObjectBounds(object);
  if (
    Math.max(a.x, b.x) < box.x - reach ||
    Math.min(a.x, b.x) > box.x + box.width + reach ||
    Math.max(a.y, b.y) < box.y - reach ||
    Math.min(a.y, b.y) > box.y + box.height + reach
  ) {
    return false;
  }

  switch (object.type) {
    case "PATH":
    case "LINE":
    case "ARROW": {
      const pts = (object.data.points as number[]) ?? [];
      if (pts.length < 2) return false;
      if (pts.length < 4) return segmentDistance(a, b, abs(object, pts[0], pts[1]), abs(object, pts[0], pts[1])) <= reach;
      for (let i = 0; i + 3 < pts.length; i += 2) {
        if (segmentDistance(a, b, abs(object, pts[i], pts[i + 1]), abs(object, pts[i + 2], pts[i + 3])) <= reach) return true;
      }
      return false;
    }
    case "RECTANGLE": {
      const filled = Boolean(object.data.fill);
      if (filled && segmentTouchesBox(a, b, box, radius)) return true;
      const c = [
        { x: box.x, y: box.y },
        { x: box.x + box.width, y: box.y },
        { x: box.x + box.width, y: box.y + box.height },
        { x: box.x, y: box.y + box.height },
      ];
      return c.some((p, i) => segmentDistance(a, b, p, c[(i + 1) % 4]) <= reach);
    }
    default:
      // TEXT, IMAGE, anything box-shaped: touching the box counts.
      return segmentTouchesBox(a, b, box, radius);
  }
}

function abs(object: WhiteboardObjectRecord, x: number, y: number): Pt {
  return { x: object.x + x, y: object.y + y };
}

function segmentTouchesBox(a: Pt, b: Pt, box: { x: number; y: number; width: number; height: number }, r: number): boolean {
  const inside = (p: Pt) => p.x >= box.x - r && p.x <= box.x + box.width + r && p.y >= box.y - r && p.y <= box.y + box.height + r;
  if (inside(a) || inside(b)) return true;
  const c = [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
    { x: box.x, y: box.y + box.height },
  ];
  return c.some((p, i) => segmentDistance(a, b, p, c[(i + 1) % 4]) <= r);
}

function pointToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Shortest distance between segments AB and CD (0 when they cross). */
function segmentDistance(a: Pt, b: Pt, c: Pt, d: Pt): number {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(pointToSegment(a, c, d), pointToSegment(b, c, d), pointToSegment(c, a, b), pointToSegment(d, a, b));
}
