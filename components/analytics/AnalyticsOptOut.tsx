"use client";

import { useSyncExternalStore } from "react";
import { OPT_OUT_KEY, setAnalyticsOptOut } from "@/lib/analytics/visitors/client";
import { toast } from "@/lib/toast";

type State = "loading" | "on" | "off" | "browser-signal";

const listeners = new Set<() => void>();

function readState(): State {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl === true || nav.doNotTrack === "1") return "browser-signal";
  try {
    return window.localStorage.getItem(OPT_OUT_KEY) === "1" ? "off" : "on";
  } catch {
    return "on";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Lets a visitor switch first-party website analytics off (or back on) for this browser. */
export function AnalyticsOptOut() {
  const state = useSyncExternalStore<State>(subscribe, readState, () => "loading");

  const toggle = (optOut: boolean) => {
    setAnalyticsOptOut(optOut);
    listeners.forEach((listener) => listener());
    toast.success(optOut ? "Website analytics turned off for this browser." : "Website analytics turned back on.");
  };

  return (
    <div className="rounded-2xl border border-border bg-white p-6 sm:p-8">
      <h2 className="text-xl font-semibold text-ink">Your analytics choice</h2>
      <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
        {state === "browser-signal"
          ? "Your browser is sending a Do-Not-Track or Global Privacy Control signal, so we are not recording your visits."
          : state === "off"
            ? "Website analytics is off for this browser. We are not recording your visits."
            : "Website analytics is on for this browser. You can turn it off at any time; it does not affect how the site works."}
      </p>
      {state === "on" || state === "off" ? (
        <button
          type="button"
          onClick={() => toggle(state === "on")}
          className="mt-4 inline-flex items-center rounded-full border border-border-strong bg-white px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface"
        >
          {state === "on" ? "Turn off website analytics" : "Turn website analytics back on"}
        </button>
      ) : null}
    </div>
  );
}
