import { create } from "zustand";
import type { WhiteboardTool } from "./whiteboardStore";

/**
 * Palm rejection for stylus users (iPad + Pencil, Android/Windows pens).
 *
 * Two layers:
 *  1. Stylus mode — the first time a pen touches the board we remember it,
 *     and from then on every finger/palm touch is ignored by the drawing,
 *     erasing and selecting tools (the Pan tool still takes fingers). Turning
 *     the toggle off restores finger drawing.
 *  2. Contact-size heuristic — even without a pen, a touch whose contact
 *     area is far bigger than a fingertip is treated as a resting palm.
 *
 * The stage additionally locks onto one pointer per stroke and drops a
 * finger stroke the moment a pen lands (palms usually touch down first).
 */

const STORAGE_KEY = "wb:palm-rejection";
/** Contact width/height (CSS px) above which a touch is treated as a palm. A fingertip reports ~10–25. */
const PALM_CONTACT_PX = 45;

type PalmRejectionState = {
  enabled: boolean;
  /** A pen has touched the board in this session. */
  stylusDetected: boolean;
  setEnabled: (enabled: boolean) => void;
  markStylus: () => void;
};

function readEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export const usePalmRejectionStore = create<PalmRejectionState>((set, get) => ({
  enabled: readEnabled(),
  stylusDetected: false,
  setEnabled: (enabled) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
    } catch {
      // private mode etc. — the toggle still works for this session
    }
    set({ enabled });
  },
  markStylus: () => {
    if (!get().stylusDetected) set({ stylusDetected: true });
  },
}));

export type InputKind = "pen" | "touch" | "mouse";

/** Classifies a native pointer/touch/mouse event. iOS reports Apple Pencil touches as touchType "stylus". */
export function inputKindOf(evt: Event): InputKind {
  if (typeof PointerEvent !== "undefined" && evt instanceof PointerEvent) {
    if (evt.pointerType === "pen") return "pen";
    if (evt.pointerType === "touch") return "touch";
    return "mouse";
  }
  if (typeof TouchEvent !== "undefined" && evt instanceof TouchEvent) {
    const touches = Array.from(evt.changedTouches) as (Touch & { touchType?: string })[];
    return touches.length > 0 && touches.every((t) => t.touchType === "stylus") ? "pen" : "touch";
  }
  return "mouse";
}

function isPalmSized(evt: Event): boolean {
  if (typeof PointerEvent !== "undefined" && evt instanceof PointerEvent) {
    return evt.width > PALM_CONTACT_PX || evt.height > PALM_CONTACT_PX;
  }
  if (typeof TouchEvent !== "undefined" && evt instanceof TouchEvent) {
    return Array.from(evt.changedTouches).some(
      (t) => t.radiusX * 2 > PALM_CONTACT_PX || t.radiusY * 2 > PALM_CONTACT_PX,
    );
  }
  return false;
}

/**
 * True when this input should be ignored by `tool`. Pen input also flips the
 * board into stylus mode as a side effect.
 */
export function shouldRejectInput(evt: Event, tool: WhiteboardTool): boolean {
  const kind = inputKindOf(evt);
  const state = usePalmRejectionStore.getState();
  if (kind === "pen") {
    state.markStylus();
    return false;
  }
  if (kind === "mouse" || !state.enabled || tool === "pan") return false;
  return state.stylusDetected || isPalmSized(evt);
}
