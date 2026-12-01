"use client";

import { useLiveStatus, useLiveUpdatesPoller } from "@/lib/client/liveUpdates";
import { cn } from "@/lib/cn";

/**
 * Starts the live-update poller (lib/client/liveUpdates.ts) and shows a small
 * "Live" pill, so people know they don't need to refresh. Rendered once, in
 * the dashboard TopBar, which every dashboard (admin, teacher, student,
 * parent) shares.
 */
export function LiveUpdates() {
  useLiveUpdatesPoller();
  const status = useLiveStatus();
  const live = status === "live";

  return (
    <span
      className={cn(
        "hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex",
        live ? "border-success/30 bg-success/10 text-success" : "border-border bg-surface text-muted",
      )}
      title={
        live
          ? "This dashboard updates automatically. No need to refresh."
          : status === "offline"
            ? "Live updates paused (connection problem). Retrying…"
            : "Connecting live updates…"
      }
      role="status"
    >
      <span className="relative flex h-2 w-2">
        {live ? <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" /> : null}
        <span className={cn("relative inline-flex h-2 w-2 rounded-full", live ? "bg-success" : "bg-muted-2")} />
      </span>
      {live ? "Live" : status === "offline" ? "Offline" : "…"}
    </span>
  );
}
