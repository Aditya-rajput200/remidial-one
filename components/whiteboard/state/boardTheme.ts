import { create } from "zustand";

/**
 * Whiteboard light/dark theme — a personal DISPLAY preference. It never
 * touches saved object colours, so each participant can pick their own and
 * the class-notes PDF always renders the board in its real (light) colours.
 */

const STORAGE_KEY = "wb:theme";

export const BOARD_BG = { light: "#ffffff", dark: "#18181b" } as const;
/** What near-black ink is shown as on the dark board. */
const DARK_INK = "#ececec";

type BoardThemeState = {
  dark: boolean;
  toggle: () => void;
};

function readDark(): boolean {
  if (typeof window === "undefined") return false;
  try {
    // Light by default; dark only once the user has switched it on.
    return window.localStorage.getItem(STORAGE_KEY) === "dark";
  } catch {
    return false;
  }
}

export const useBoardThemeStore = create<BoardThemeState>((set, get) => ({
  dark: readDark(),
  toggle: () => {
    const dark = !get().dark;
    try {
      window.localStorage.setItem(STORAGE_KEY, dark ? "dark" : "light");
    } catch {
      // private mode — still toggles for this session
    }
    set({ dark });
  },
}));

/**
 * Display colour for an ink colour. On the dark board, black/near-black ink
 * (the default pen) flips to near-white so it stays readable; every other
 * colour (red, blue, green, orange…) is kept as is.
 */
export function inkFor<T extends string | undefined>(color: T, dark: boolean): T | string {
  if (!dark || !color) return color;
  const rgb = parseHex(color);
  if (!rgb) return color;
  return luminance(rgb) < 0.06 ? DARK_INK : color;
}

/** Hook form: re-renders when the theme flips. */
export function useInk(): <T extends string | undefined>(color: T) => T | string {
  const dark = useBoardThemeStore((s) => s.dark);
  return (color) => inkFor(color, dark);
}

/**
 * Highlighter strokes are stored with "multiply" (so they tint, never cover,
 * on white). Multiply against a dark board makes them vanish — use a plain
 * translucent stroke there instead.
 */
export function compositeFor(
  composite: GlobalCompositeOperation | undefined,
  dark: boolean,
): GlobalCompositeOperation | undefined {
  return dark && composite === "multiply" ? undefined : composite;
}

function parseHex(color: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return null;
  const hex = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
