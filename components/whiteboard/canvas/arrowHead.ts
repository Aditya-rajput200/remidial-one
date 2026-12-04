/** Arrowhead length/width for a given stroke — same everywhere an arrow is drawn (live, preview, PDF export). */
export function arrowHeadSize(strokeWidth: number): number {
  return Math.max(10, strokeWidth * 3.5);
}
