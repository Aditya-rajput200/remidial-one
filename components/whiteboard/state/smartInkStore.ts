import { create } from "zustand";

/** Smart ink (stroke smoothing + shape snapping, see canvas/smartInk.ts) — on by default, remembered per browser. */
const STORAGE_KEY = "wb:smart-ink";

type SmartInkState = {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
};

function readEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export const useSmartInkStore = create<SmartInkState>((set) => ({
  enabled: readEnabled(),
  setEnabled: (enabled) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
    } catch {
      // private mode — still applies for this session
    }
    set({ enabled });
  },
}));
