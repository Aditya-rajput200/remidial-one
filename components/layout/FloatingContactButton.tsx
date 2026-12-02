import { whatsappHref } from "@/lib/seo";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { TrackedWhatsAppLink } from "@/components/leads/TrackedWhatsAppLink";

// Hidden on mobile while a money page's StickyLeadBar is mounted (see the
// body[data-sticky-bar] rule in globals.css). The bar has its own contextual
// WhatsApp button, so two overlapping green buttons would be redundant.
export function FloatingContactButton() {
  return (
    <TrackedWhatsAppLink
      href={whatsappHref("Hi Remedial One! I'd like to learn more about your one-to-one tutoring and free learning-gap assessment. Could you guide me on the next steps?")}
      placement="floating-button"
      ariaLabel="Chat with Remedial One on WhatsApp"
      data-floating-contact
      className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-semibold text-white shadow-lift transition-transform duration-200 hover:scale-105 sm:bottom-6 sm:right-6"
    >
      <WhatsAppIcon className="h-5 w-5" aria-hidden />
      <span className="hidden sm:inline">Need Help?</span>
    </TrackedWhatsAppLink>
  );
}
