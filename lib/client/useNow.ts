"use client";

import { useEffect, useState } from "react";

/**
 * The current time, re-rendering every `intervalMs`. Used where a screen has
 * to change on its own as time passes: a Join button unlocking 15 minutes
 * before class, or the overview rolling from today to tomorrow at 10 pm.
 *
 * Starts as `null` on the server and first client render, so server and
 * client markup always match (no hydration mismatch from two different
 * clocks); callers render their time-dependent part once it's set.
 */
export function useNow(intervalMs = 30_000): Date | null {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [intervalMs]);

  return now;
}
