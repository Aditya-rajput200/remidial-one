"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { create } from "zustand";
import { isThemedPath, THEME_STORAGE_KEY, type ThemePreference } from "@/lib/theme/theme";

type ThemeState = {
  preference: ThemePreference;
  /** OS setting, tracked live so "system" follows it without a reload. */
  systemDark: boolean;
  setPreference: (preference: ThemePreference) => void;
};

/** Light unless the visitor has picked something else. */
function readPreference(): ThemePreference {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "dark" || stored === "system" ? stored : "light";
  } catch {
    return "light";
  }
}

function readSystemDark(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches);
}

export const useThemeStore = create<ThemeState>((set) => ({
  preference: readPreference(),
  systemDark: readSystemDark(),
  setPreference: (preference) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // private mode — still applies for this visit
    }
    set({ preference });
  },
}));

export function resolveDark(preference: ThemePreference, systemDark: boolean): boolean {
  return preference === "dark" || (preference === "system" && systemDark);
}

/** True when the current page is rendering dark. */
export function useIsDark(): boolean {
  const pathname = usePathname();
  const preference = useThemeStore((s) => s.preference);
  const systemDark = useThemeStore((s) => s.systemDark);
  return isThemedPath(pathname ?? "") && resolveDark(preference, systemDark);
}

/**
 * Mounted once in the root layout: keeps the `dark` class on <html> in sync
 * with the route (dashboards themed, marketing always light), the saved
 * preference, the OS setting, and other tabs changing the preference.
 */
export function ThemeController() {
  const dark = useIsDark();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.style.colorScheme = dark ? "dark" : "light";
  }, [dark]);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onSystem = () => useThemeStore.setState({ systemDark: Boolean(media?.matches) });
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) useThemeStore.setState({ preference: readPreference() });
    };
    media?.addEventListener("change", onSystem);
    window.addEventListener("storage", onStorage);
    return () => {
      media?.removeEventListener("change", onSystem);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return null;
}
