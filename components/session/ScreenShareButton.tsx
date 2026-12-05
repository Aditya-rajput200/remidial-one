"use client";

import { useSyncExternalStore } from "react";
import { TrackToggle } from "@livekit/components-react";
import { Track } from "livekit-client";
import { MonitorUp } from "lucide-react";
import { toast } from "@/lib/toast";

/** True when this browser can share a screen/window/tab (desktop browsers). */
function canShareScreen(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";
}

/**
 * Screen-share control that never disappears.
 *
 * LiveKit's own ControlBar silently HIDES its share button when the browser
 * has no getDisplayMedia — which is every tablet and phone browser (iPad
 * Safari/Chrome, Android Chrome). Teachers on a tablet then think the feature
 * is missing. Here the button is always shown: on a laptop it shares as
 * usual; on a tablet it explains why the browser can't share and points to
 * the whiteboard, which works everywhere.
 */
export function ScreenShareButton({ onUseWhiteboard }: { onUseWhiteboard?: () => void }) {
  // Browser capability is only known after mount; render the fallback first.
  const supported = useSyncExternalStore(
    () => () => {},
    canShareScreen,
    () => false,
  );

  if (supported) {
    return (
      <TrackToggle
        source={Track.Source.ScreenShare}
        captureOptions={{ audio: true, selfBrowserSurface: "include" }}
        showIcon
        className="lk-button"
      >
        Share screen
      </TrackToggle>
    );
  }

  return (
    <button
      type="button"
      className="lk-button"
      aria-label="Share screen"
      title="Share screen"
      onClick={() =>
        toast.info("Screen sharing isn't available on this device", {
          description:
            "Tablet and phone browsers (iPad, Android) don't allow websites to share the screen. Join from a laptop to share your screen — or put your PDF or images on the whiteboard, which everyone sees live.",
          duration: 9000,
          ...(onUseWhiteboard ? { action: { label: "Open whiteboard", onClick: onUseWhiteboard } } : {}),
        })
      }
    >
      <MonitorUp className="h-4 w-4" aria-hidden />
      <span className="max-sm:hidden">Share screen</span>
    </button>
  );
}
