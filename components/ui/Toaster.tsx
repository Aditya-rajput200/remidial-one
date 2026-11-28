"use client";

import { Toaster as SonnerToaster } from "sonner";
import { CheckCircle2, XCircle, AlertTriangle, Info, Loader2, X } from "lucide-react";

/**
 * App-wide toast host (sonner). Mounted once in the root layout so the
 * marketing site, every dashboard and the session room share one stack.
 * Fire toasts with `toast` / `toastError` / `confirmToast` from `@/lib/toast`.
 *
 * `unstyled` drops sonner's injected visual CSS (it is unlayered, so it would
 * beat Tailwind utilities); positioning, stacking and swipe still come from
 * sonner. Top-center keeps clear of the floating WhatsApp button, the
 * dashboard mobile bottom nav and the session-room controls.
 */
export function Toaster() {
  return (
    <SonnerToaster
      position="top-center"
      offset={{ top: 16 }}
      mobileOffset={{ top: 12, left: 12, right: 12 }}
      gap={10}
      visibleToasts={4}
      closeButton
      containerAriaLabel="Notifications"
      icons={{
        success: <CheckCircle2 className="h-[18px] w-[18px] text-lime-deep" strokeWidth={2} aria-hidden />,
        error: <XCircle className="h-[18px] w-[18px] text-error" strokeWidth={2} aria-hidden />,
        warning: <AlertTriangle className="h-[18px] w-[18px] text-warning" strokeWidth={2} aria-hidden />,
        info: <Info className="h-[18px] w-[18px] text-ink" strokeWidth={2} aria-hidden />,
        loading: <Loader2 className="h-[18px] w-[18px] animate-spin text-muted" strokeWidth={2} aria-hidden />,
        close: <X className="h-3.5 w-3.5" aria-hidden />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group relative flex w-full flex-wrap items-start gap-x-3 gap-y-2.5 rounded-2xl border bg-white py-3.5 pl-4 pr-10 font-sans text-ink shadow-lift sm:w-[var(--width)]",
          // basis-48: a short single button (e.g. "View") stays inline; a
          // Cancel + Confirm pair wraps onto its own row under the text.
          content: "flex min-w-0 flex-1 basis-48 flex-col gap-0.5",
          title: "whitespace-pre-line text-sm font-semibold leading-snug",
          description: "whitespace-pre-line text-[13px] leading-relaxed text-muted",
          icon: "mt-px flex h-5 w-5 shrink-0 items-center justify-center",
          closeButton:
            "absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full text-muted-2 transition-colors hover:bg-surface hover:text-ink",
          actionButton:
            "ml-1 shrink-0 self-center rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-ink-soft",
          // ml-8 lines a wrapped button row up with the text (icon 20px + gap 12px).
          cancelButton:
            "ml-8 shrink-0 self-center rounded-full border border-border-strong px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-surface",
          // Type is carried by the coloured icon; a tinted border keeps errors
          // and warnings distinguishable at a glance without a heavy stripe.
          // Each type sets its own border colour (sonner concatenates class
          // lists without merging, so the base `toast` class sets none).
          default: "border-border",
          success: "border-border",
          info: "border-border",
          loading: "border-border",
          error: "border-error/30",
          warning: "border-warning/30",
        },
      }}
    />
  );
}
