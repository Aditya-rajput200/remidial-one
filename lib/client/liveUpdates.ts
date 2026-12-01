"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { invalidateApi, onApiCacheClear } from "@/lib/client/apiCache";

/**
 * Live dashboard updates without a page refresh.
 *
 * One poller per tab (started by <LiveUpdates/> in the TopBar) asks
 * /api/live for a change token per data area every POLL_MS while the tab is
 * visible, and immediately when the tab regains focus. When a token changes:
 *
 *  1. every `useApi` query currently on screen is refetched (invalidateApi),
 *     which covers most dashboard pages with no per-page code;
 *  2. `useLiveRefresh` subscribers are called, for pages and stores that
 *     fetch on their own (inquiries, teacher leads, the student/mentor data
 *     stores, the notification bell).
 *
 * The cache keeps the old object when a refetch returns identical data, so a
 * refresh triggered by an unrelated change doesn't re-render or reset forms.
 */

const POLL_MS = 15_000;
const MIN_GAP_MS = 3_000;

type Listener = (changed: ReadonlySet<string>) => void;

const listeners = new Set<Listener>();
let lastScopes: Record<string, string> | null = null;
let lastPollAt = 0;
let inflight: Promise<void> | null = null;
let status: "connecting" | "live" | "offline" = "connecting";
const statusListeners = new Set<() => void>();

function setStatus(next: typeof status) {
  if (status === next) return;
  status = next;
  statusListeners.forEach((l) => l());
}

// A different signed-in user must not see the previous user's tokens as "changed".
onApiCacheClear(() => {
  lastScopes = null;
});

async function poll(): Promise<void> {
  if (inflight) return inflight;
  lastPollAt = Date.now();
  inflight = (async () => {
    try {
      const res = await fetch("/api/live", { cache: "no-store" });
      if (!res.ok) {
        setStatus("offline");
        return;
      }
      const body = (await res.json()) as { scopes?: Record<string, string> };
      const scopes = body.scopes ?? {};
      setStatus("live");
      const previous = lastScopes;
      lastScopes = scopes;
      if (!previous) return; // first poll only seeds the baseline

      const changed = new Set<string>();
      for (const key of new Set([...Object.keys(previous), ...Object.keys(scopes)])) {
        if (previous[key] !== scopes[key]) changed.add(key);
      }
      if (changed.size === 0) return;

      invalidateApi("/api/");
      listeners.forEach((listener) => {
        try {
          listener(changed);
        } catch (error) {
          console.error("[live] listener failed", error);
        }
      });
    } catch {
      setStatus("offline");
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Ask for an immediate check (e.g. right after this tab saved something). */
export function pokeLiveUpdates() {
  if (Date.now() - lastPollAt >= MIN_GAP_MS) void poll();
}

/** Subscribe to change events; returns an unsubscribe function. */
export function onLiveChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Calls `callback` whenever live data changes. Pass `scopes` to react only to
 * some areas (e.g. ["notifications"]); omit it to react to any change.
 */
export function useLiveRefresh(callback: () => void, scopes?: readonly string[]) {
  const callbackRef = useRef(callback);
  const scopesKey = scopes?.join(",") ?? "";
  useEffect(() => {
    callbackRef.current = callback;
  });
  useEffect(() => {
    const wanted = scopesKey ? scopesKey.split(",") : null;
    return onLiveChange((changed) => {
      if (!wanted || wanted.some((s) => changed.has(s))) callbackRef.current();
    });
  }, [scopesKey]);
}

/** "connecting" | "live" | "offline", for the small indicator in the TopBar. */
export function useLiveStatus() {
  return useSyncExternalStore(
    (l) => {
      statusListeners.add(l);
      return () => {
        statusListeners.delete(l);
      };
    },
    () => status,
    () => "connecting" as const,
  );
}

let mounted = 0;

/** Starts the poller; mount once per dashboard (ref-counted, safe to double-mount). */
export function useLiveUpdatesPoller() {
  useEffect(() => {
    mounted++;
    if (mounted > 1) {
      return () => {
        mounted--;
      };
    }

    void poll();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, POLL_MS);
    const onWake = () => {
      if (document.visibilityState === "visible" && Date.now() - lastPollAt >= MIN_GAP_MS) void poll();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);

    return () => {
      mounted--;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
    };
  }, []);
}
