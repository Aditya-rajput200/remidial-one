"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import {
  getVisitorHash,
  newPageviewId,
  sendEvents,
  touchSession,
  trackingBlocked,
} from "@/lib/analytics/visitors/client";

// First-party visitor analytics for marketing pages: one pageview per route,
// time on page (visible time only), scroll depth, and Core Web Vitals for the
// page that was hard-loaded. Mounted in app/(marketing)/layout.tsx only, so
// dashboards, admin and API routes are never tracked. Renders nothing.

type CurrentPage = {
  pageviewId: string;
  sessionId: string;
  visibleSince: number | null;
  visibleMs: number;
  maxScroll: number;
};

let current: CurrentPage | null = null;
/** Pageview of the hard page load — Web Vitals belong to it. */
let landing: { pageviewId: string; sessionId: string } | null = null;
let pendingVitals: { name: string; value: number }[] = [];
let isFirstPageview = true;

const VITALS = new Set(["LCP", "INP", "CLS", "FCP", "TTFB"]);

function scrollPercent(): number {
  const doc = document.documentElement;
  const total = doc.scrollHeight;
  if (!total) return 100;
  return Math.min(100, Math.max(0, Math.round(((window.scrollY + window.innerHeight) / total) * 100)));
}

function visibleTime(page: CurrentPage, now = Date.now()): number {
  return page.visibleMs + (page.visibleSince !== null ? now - page.visibleSince : 0);
}

function endEvent(page: CurrentPage) {
  return {
    t: "end",
    s: page.sessionId,
    p: page.pageviewId,
    dur: Math.min(6 * 60 * 60 * 1000, Math.round(visibleTime(page))),
    scroll: page.maxScroll,
  };
}

function vitalEvent(target: { pageviewId: string; sessionId: string }, name: string, value: number) {
  return { t: "vit", s: target.sessionId, p: target.pageviewId, name, value: Math.max(0, value) };
}

// Stable reference, as useReportWebVitals requires, so metrics aren't re-reported.
function reportVital(metric: { name: string; value: number }) {
  if (!VITALS.has(metric.name) || trackingBlocked()) return;
  if (!landing) {
    pendingVitals.push({ name: metric.name, value: metric.value });
    return;
  }
  sendEvents([vitalEvent(landing, metric.name, metric.value)]);
}

function externalReferrerHost(): string | undefined {
  try {
    if (!document.referrer) return undefined;
    const host = new URL(document.referrer).hostname;
    return host && host !== window.location.hostname ? host : undefined;
  } catch {
    return undefined;
  }
}

function utmFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const pick = (key: string) => params.get(key)?.trim().slice(0, 100) || undefined;
  const utm = {
    source: pick("utm_source"),
    medium: pick("utm_medium"),
    campaign: pick("utm_campaign"),
    term: pick("utm_term"),
    content: pick("utm_content"),
  };
  return utm.source || utm.campaign ? utm : undefined;
}

export function VisitorTracker() {
  const pathname = usePathname();
  useReportWebVitals(reportVital);

  // One pageview per route; the cleanup reports time/scroll for the page being left.
  useEffect(() => {
    if (trackingBlocked()) return;
    let cancelled = false;

    void (async () => {
      const visitorHash = await getVisitorHash();
      if (cancelled) return;
      const utm = utmFromUrl();
      const session = touchSession(utm?.campaign ?? utm?.source);
      const pageviewId = newPageviewId();
      const hardLoad = isFirstPageview;
      isFirstPageview = false;

      current = {
        pageviewId,
        sessionId: session.id,
        visibleSince: document.visibilityState === "visible" ? Date.now() : null,
        visibleMs: 0,
        maxScroll: scrollPercent(),
      };
      const events: unknown[] = [
        {
          t: "pv",
          v: visitorHash,
          s: session.id,
          p: pageviewId,
          path: window.location.pathname,
          ...(session.isNew ? { ref: hardLoad ? externalReferrerHost() : undefined, utm } : {}),
          touch: navigator.maxTouchPoints > 1,
        },
      ];
      if (hardLoad) {
        const target = { pageviewId, sessionId: session.id };
        landing = target;
        // Vitals that fired before the pageview existed ride in the same batch,
        // which the server processes in order (pageview first).
        events.push(...pendingVitals.slice(0, 9).map((v) => vitalEvent(target, v.name, v.value)));
        pendingVitals = [];
      }
      sendEvents(events);
    })();

    return () => {
      cancelled = true;
      if (current) {
        sendEvents([endEvent(current)]);
        current = null;
      }
    };
  }, [pathname]);

  // Scroll depth, visible-time bookkeeping, and a final report when the tab is hidden or closed.
  useEffect(() => {
    if (trackingBlocked()) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (current) current.maxScroll = Math.max(current.maxScroll, scrollPercent());
      });
    };
    const flush = () => {
      if (!current) return;
      sendEvents([endEvent(current)]);
    };
    const onVisibility = () => {
      if (!current) return;
      if (document.visibilityState === "hidden") {
        current.visibleMs = visibleTime(current);
        current.visibleSince = null;
        flush();
      } else if (current.visibleSince === null) {
        current.visibleSince = Date.now();
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, []);

  return null;
}
