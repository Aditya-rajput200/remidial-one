"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

/**
 * Tiny stale-while-revalidate cache for client-side GET requests.
 *
 * Why: dashboard pages are client components that fetch in effects. Without a
 * cache, every navigation remounts the page, throws away the data, shows a
 * skeleton and refetches — so moving between pages always feels slow. With
 * this, a revisited page renders its last-known data instantly and refreshes
 * in the background; concurrent callers for the same URL share one request.
 *
 * The store is module-level, so it lives for the lifetime of the browser tab
 * (never on the server — it is only ever written from effects/event handlers).
 * It is keyed by URL, not by user, so it MUST be cleared whenever the signed-in
 * user changes — SessionProvider calls `clearApiCache()` on login/signup/logout.
 */

type Entry = {
  data?: unknown;
  error?: string;
  /** When `data`/`error` was last settled (ms epoch). 0 = never / invalidated. */
  updatedAt: number;
  inflight?: Promise<unknown>;
};

const store = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();
/** Bumped by clearApiCache so a request started before the clear can't repopulate it. */
let generation = 0;

/** Re-requests within this window reuse the cached value instead of refetching. */
const DEFAULT_DEDUPE_MS = 2_000;

function emit(key: string) {
  listeners.get(key)?.forEach((listener) => listener());
}

function setEntry(key: string, entry: Entry) {
  store.set(key, entry);
  emit(key);
}

function sameJson(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/** fetch + JSON parse that throws an Error carrying the API's `error` message on non-2xx. */
export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((body as { error?: string })?.error || `Request failed (${res.status})`);
  }
  return body as T;
}

/** Fetches `key` (deduped against an in-flight request) and stores the result. */
export function revalidateApi<T = unknown>(key: string): Promise<T | undefined> {
  const current = store.get(key);
  if (current?.inflight) return current.inflight as Promise<T | undefined>;

  const startedIn = generation;
  const inflight = fetchJson<T>(key).then(
    (fetched) => {
      // Background/live refreshes usually return identical data. Keep the old
      // object then, so components (and forms seeded from `data`) don't
      // re-render or reset for a no-op refresh.
      const prev = store.get(key)?.data;
      const data = prev !== undefined && sameJson(prev, fetched) ? (prev as T) : fetched;
      if (startedIn === generation) setEntry(key, { data, updatedAt: Date.now() });
      return data;
    },
    (err: unknown) => {
      if (startedIn === generation) {
        const prev = store.get(key);
        setEntry(key, {
          data: prev?.data,
          error: err instanceof Error ? err.message : "Request failed",
          updatedAt: Date.now(),
        });
      }
      return undefined;
    },
  );
  setEntry(key, { ...current, updatedAt: current?.updatedAt ?? 0, inflight });
  return inflight;
}

/** Marks every cached URL starting with `prefix` stale and refetches the ones on screen. */
export function invalidateApi(prefix: string) {
  for (const [key, entry] of store) {
    if (!key.startsWith(prefix)) continue;
    store.set(key, { ...entry, updatedAt: 0 });
    if (listeners.get(key)?.size) void revalidateApi(key);
  }
}

const clearHooks = new Set<() => void>();

/** Lets other client caches (e.g. createUserScopedStore) be wiped by clearApiCache. */
export function onApiCacheClear(hook: () => void) {
  clearHooks.add(hook);
}

/** Drops everything — call when the signed-in user changes. */
export function clearApiCache() {
  generation++;
  store.clear();
  listeners.forEach((set) => set.forEach((listener) => listener()));
  clearHooks.forEach((hook) => hook());
}

/** Warms the cache ahead of navigation (e.g. on link hover). */
export function prefetchApi(key: string) {
  const entry = store.get(key);
  if (entry?.inflight || (entry && Date.now() - entry.updatedAt < DEFAULT_DEDUPE_MS * 5)) return;
  void revalidateApi(key);
}

export type UseApiResult<T> = {
  /** Latest data (possibly stale while revalidating). `undefined` until the first load. */
  data: T | undefined;
  error: string | undefined;
  /** True only when there is nothing to show yet. */
  isLoading: boolean;
  /** True whenever a request for this key is in flight (incl. background refreshes). */
  isValidating: boolean;
  /** Optimistically replace the cached value (pass a function to derive from the previous one). */
  mutate: (next: T | ((prev: T | undefined) => T | undefined)) => void;
  /** Force a refetch, ignoring the dedupe window. */
  refresh: () => Promise<T | undefined>;
};

/**
 * Stale-while-revalidate GET hook. Pass `null` to skip fetching.
 *
 * `keepPreviousData` keeps showing the last successful result while a new key
 * (e.g. a search query) loads, instead of flashing back to a skeleton.
 */
export function useApi<T>(
  url: string | null,
  options: { dedupeMs?: number; keepPreviousData?: boolean } = {},
): UseApiResult<T> {
  const { dedupeMs = DEFAULT_DEDUPE_MS, keepPreviousData = false } = options;

  const subscribe = useCallback(
    (listener: () => void) => {
      if (!url) return () => {};
      let set = listeners.get(url);
      if (!set) {
        set = new Set();
        listeners.set(url, set);
      }
      set.add(listener);
      return () => {
        set.delete(listener);
        if (set.size === 0) listeners.delete(url);
      };
    },
    [url],
  );

  const entry = useSyncExternalStore(
    subscribe,
    () => (url ? store.get(url) : undefined),
    () => undefined,
  );

  useEffect(() => {
    if (!url) return;
    const current = store.get(url);
    const fresh = current && !current.inflight && current.updatedAt > 0 && Date.now() - current.updatedAt < dedupeMs;
    if (!fresh) void revalidateApi(url);
  }, [url, dedupeMs]);

  // "Adjust state while rendering" — remembers the last settled data so a key
  // change can keep showing it. Bounded: only runs when `data` changes.
  const current = entry?.data as T | undefined;
  const [previous, setPrevious] = useState<T | undefined>(undefined);
  if (keepPreviousData && current !== undefined && current !== previous) setPrevious(current);
  const data = current !== undefined ? current : keepPreviousData ? previous : undefined;

  const mutate = useCallback<UseApiResult<T>["mutate"]>(
    (next) => {
      if (!url) return;
      const prev = store.get(url);
      const value =
        typeof next === "function"
          ? (next as (p: T | undefined) => T | undefined)(prev?.data as T | undefined)
          : next;
      setEntry(url, { ...prev, data: value, error: undefined, updatedAt: Date.now() });
    },
    [url],
  );

  const refresh = useCallback(() => {
    if (!url) return Promise.resolve(undefined);
    const prev = store.get(url);
    if (prev && !prev.inflight) store.set(url, { ...prev, updatedAt: 0 });
    return revalidateApi<T>(url);
  }, [url]);

  return {
    data,
    error: entry?.error,
    isLoading: data === undefined && !entry?.error,
    isValidating: Boolean(entry?.inflight),
    mutate,
    refresh,
  };
}

/** Debounces a fast-changing value (e.g. a search box) so each keystroke isn't a request. */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
