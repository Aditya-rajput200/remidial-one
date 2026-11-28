"use client";

import { useSyncExternalStore } from "react";
import { onApiCacheClear } from "@/lib/client/apiCache";

/**
 * A tab-lifetime, single-user store for an aggregated client data blob (e.g.
 * the student/mentor dashboard data). Every component using it shares one
 * copy, so navigating between dashboard pages renders instantly from memory
 * while a background reload keeps it fresh, and concurrent mounts share one
 * in-flight load instead of each firing their own requests.
 *
 * State is tagged with the userId it was loaded for and is ignored for any
 * other user; it is also wiped by `clearApiCache()` on login/logout.
 */
export function createUserScopedStore<T>(options: { maxAgeMs?: number } = {}) {
  const maxAgeMs = options.maxAgeMs ?? 2_000;

  let state: { userId: string; data: T } | null = null;
  let loadedAt = 0;
  let inflight: { userId: string; promise: Promise<void> } | null = null;
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((listener) => listener());

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const getSnapshot = () => state;
  const getServerSnapshot = () => null;

  function get(userId: string): T | null {
    return state?.userId === userId ? state.data : null;
  }

  function set(userId: string, data: T) {
    state = { userId, data };
    loadedAt = Date.now();
    emit();
  }

  /** Applies `updater` to the current user's data; returns the new value or null if none is loaded. */
  function update(userId: string, updater: (prev: T) => T): T | null {
    if (state?.userId !== userId) return null;
    const next = updater(state.data);
    state = { userId, data: next };
    emit();
    return next;
  }

  /** Loads (or background-refreshes) data for `userId`, deduping concurrent and very recent loads. */
  function load(userId: string, loader: (previous: T | null) => Promise<T>, opts: { force?: boolean } = {}) {
    if (inflight?.userId === userId) return inflight.promise;
    if (!opts.force && state?.userId === userId && Date.now() - loadedAt < maxAgeMs) return Promise.resolve();

    const promise = loader(get(userId))
      .then((data) => {
        // Ignore a late response if the store was cleared/switched meanwhile.
        if (inflight?.promise === promise) set(userId, data);
      })
      .catch(() => {
        /* keep showing whatever we had */
      })
      .finally(() => {
        if (inflight?.promise === promise) inflight = null;
      });
    inflight = { userId, promise };
    return promise;
  }

  function clear() {
    state = null;
    loadedAt = 0;
    inflight = null;
    emit();
  }

  onApiCacheClear(clear);

  /** Returns this user's data (null until loaded) and re-renders on change. */
  function useData(userId: string | undefined): T | null {
    const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
    return userId && snapshot?.userId === userId ? snapshot.data : null;
  }

  return { get, set, update, load, clear, useData };
}
