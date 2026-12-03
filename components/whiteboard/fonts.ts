import { Kalam } from "next/font/google";
import { useEffect, useState } from "react";

/**
 * Handwritten board font (Excalidraw-style "written by hand" look). Kalam is
 * self-hosted by next/font (no browser request to Google) and also covers
 * Devanagari, so Hindi written on the board looks handwritten too.
 */
const kalam = Kalam({ weight: ["400", "700"], subsets: ["latin", "devanagari"], display: "swap" });

/** CSS font-family string for Konva <Text> and the inline text editor. */
export const HANDWRITING_FONT = kalam.style.fontFamily;

/** Line height used by both the renderer and the editor so edit ↔ view never jumps. */
export const TEXT_LINE_HEIGHT = 1.25;

export const TEXT_SIZES = [
  { label: "S", value: 20 },
  { label: "M", value: 28 },
  { label: "L", value: 40 },
  { label: "XL", value: 56 },
] as const;

/**
 * Konva draws to a canvas and measures text once — if it draws before the web
 * font has loaded it uses (and caches) the fallback font. Renderers key off
 * this so they re-draw once the handwriting font is ready.
 */
export function useHandwritingFontReady(): boolean {
  // Already loaded (or no Font Loading API to wait on) → ready immediately.
  const [ready, setReady] = useState(
    () => typeof document === "undefined" || !document.fonts || document.fonts.check(`400 28px ${HANDWRITING_FONT}`),
  );
  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    Promise.all([document.fonts.load(`400 28px ${HANDWRITING_FONT}`), document.fonts.load(`400 28px ${HANDWRITING_FONT}`, "अ")])
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [ready]);
  return ready;
}
