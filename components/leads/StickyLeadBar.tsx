"use client";

import { useEffect } from "react";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { TrackedWhatsAppLink } from "@/components/leads/TrackedWhatsAppLink";
import { contextualWhatsappHref, type WhatsappContext } from "@/lib/leads/whatsapp";
import { trackEvent } from "@/lib/analytics/events";

/**
 * Mobile-only bottom bar for money pages: "Free gap assessment" (scrolls to the
 * inline form) + a contextual WhatsApp button. Sets body[data-sticky-bar] so
 * globals.css can hide the generic floating WhatsApp button and pad the page
 * bottom so the bar never covers the footer.
 */
export function StickyLeadBar({ pageFamily, context }: { pageFamily: string; context: WhatsappContext }) {
  useEffect(() => {
    document.body.dataset.stickyBar = "1";
    return () => {
      delete document.body.dataset.stickyBar;
    };
  }, []);

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 px-4 py-3 backdrop-blur sm:hidden">
      <div className="flex items-center gap-3">
        <a
          href="#lead-form"
          onClick={() => trackEvent("assessment_start", { placement: "sticky-bar", page_family: pageFamily })}
          className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-brand-gradient text-[15px] font-semibold text-white"
        >
          Free gap assessment
        </a>
        <TrackedWhatsAppLink
          href={contextualWhatsappHref(context)}
          placement="sticky-bar"
          pageFamily={pageFamily}
          ariaLabel="Ask on WhatsApp"
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white"
        >
          <WhatsAppIcon className="h-6 w-6" aria-hidden />
        </TrackedWhatsAppLink>
      </div>
    </div>
  );
}
