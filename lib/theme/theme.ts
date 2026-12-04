/**
 * App theme for the whole site — public pages and every dashboard — except
 * the live class / demo rooms (see UNTHEMED_PATH_PREFIXES).
 *
 * Preference is "light" (default), "dark" or "system" (follows the OS
 * light/dark setting), kept in localStorage. The resolved theme is applied as a
 * `dark` class on <html>; globals.css swaps the colour tokens under it.
 */

export type ThemePreference = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "ro:theme";

/**
 * Paths that never get the app theme — they have their own fixed look:
 * the live class room is dark by design (its whiteboard has its own
 * light/dark switch) and the teacher demo room mirrors it.
 */
export const UNTHEMED_PATH_PREFIXES = ["/session", "/demo-room"] as const;

export function isThemedPath(pathname: string): boolean {
  return !UNTHEMED_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Runs inline in <head> before first paint so a dark-mode user never sees a
 * white flash on a hard load. Kept dependency-free and tiny on purpose.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var p=location.pathname,x=${JSON.stringify(UNTHEMED_PATH_PREFIXES)};for(var i=0;i<x.length;i++){if(p===x[i]||p.indexOf(x[i]+"/")===0)return;}var s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})||"light";var d=s==="dark"||(s==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}}catch(e){}})();`;
