// Conversion events from the SEO/lead-gen plan. One tiny client helper so every
// form and CTA reports the same event names with the same parameter shape.
//
// Events go to window.dataLayer (works with GTM) and to gtag when GA4 is loaded
// (components/analytics/GoogleAnalytics.tsx, enabled by
// NEXT_PUBLIC_GA_MEASUREMENT_ID). With neither configured this is a no-op —
// it never throws and never blocks the UI.

export type ConversionEvent =
  | "generate_lead"
  | "assessment_start"
  | "assessment_complete"
  | "whatsapp_click"
  | "counselling_booked"
  | "mentor_apply";

export type EventParams = {
  /** Page family from lib/seo/inventory (e.g. "tuition-subject", "learn-concept"). */
  page_family?: string;
  page_path?: string;
  /** Which UI element fired it, e.g. "inline-form", "sticky-bar", "floating-button". */
  placement?: string;
  class_level?: string;
  subject?: string;
  lead_type?: "student" | "mentor";
  [key: string]: string | number | undefined;
};

type GtagWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (command: "event", name: string, params: Record<string, unknown>) => void;
};

export function trackEvent(name: ConversionEvent, params: EventParams = {}): void {
  if (typeof window === "undefined") return;
  const w = window as GtagWindow;
  const payload = { page_path: window.location.pathname, ...params };
  try {
    if (typeof w.gtag === "function") {
      w.gtag("event", name, payload);
    } else {
      (w.dataLayer ??= []).push({ event: name, ...payload });
    }
  } catch {
    // Analytics must never break a conversion.
  }
}
