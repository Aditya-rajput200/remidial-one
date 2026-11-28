"use client";

import type { ReactNode } from "react";
import { trackEvent } from "@/lib/analytics/events";

/** An external wa.me link that reports `whatsapp_click` with where it was clicked. */
export function TrackedWhatsAppLink({
  href,
  placement,
  pageFamily,
  className,
  children,
  ariaLabel,
  ...rest
}: {
  href: string;
  placement: string;
  pageFamily?: string;
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
  "data-floating-contact"?: boolean;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      className={className}
      onClick={() => trackEvent("whatsapp_click", { placement, page_family: pageFamily })}
      {...rest}
    >
      {children}
    </a>
  );
}
