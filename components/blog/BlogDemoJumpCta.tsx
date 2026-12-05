"use client";

import { useEffect, useState } from "react";
import { whatsappHref } from "@/lib/seo";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { TrackedWhatsAppLink } from "@/components/leads/TrackedWhatsAppLink";

/**
 * Phone/tablet bottom bar on blog posts: jump to the counselling form (which
 * sits after the article below lg) + WhatsApp. Hidden while the form itself is
 * on screen. While shown it sets body[data-sticky-bar="wide"], so globals.css
 * pads the page bottom (the bar never covers the last lines or the footer) and
 * hides the generic floating WhatsApp button the bar would otherwise sit on.
 */
export function BlogDemoJumpCta() {
  const [formVisible, setFormVisible] = useState(false);

  useEffect(() => {
    const form = document.getElementById("blog-demo-form");
    if (!form || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      ([entry]) => setFormVisible(entry.isIntersecting),
      { threshold: 0.01 },
    );
    observer.observe(form);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (formVisible) return;
    document.body.dataset.stickyBar = "wide";
    return () => {
      delete document.body.dataset.stickyBar;
    };
  }, [formVisible]);

  if (formVisible) return null;

  return (
    <div className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-2 lg:hidden">
      <a
        href="#blog-demo-form"
        className="flex h-12 flex-1 items-center justify-center rounded-xl bg-[#213f91] px-5 text-center text-sm font-bold text-white shadow-lg"
      >
        Book a Free Counselling Call
      </a>
      <TrackedWhatsAppLink
        href={whatsappHref("Hi Remedial One! I was reading your blog and have a question about my child's studies.")}
        placement="blog-sticky-bar"
        pageFamily="blog"
        ariaLabel="Ask on WhatsApp"
        className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#25D366] text-white shadow-lg"
      >
        <WhatsAppIcon className="h-6 w-6" aria-hidden />
      </TrackedWhatsAppLink>
    </div>
  );
}
