import type { ServicePage } from "@/lib/content/onlineTuition";
import type { InlineLeadFormProps } from "@/components/leads/InlineLeadForm";

/** Prefills the inline lead form from the tuition page it sits on. */
export function leadFormContextFor(page: ServicePage): InlineLeadFormProps {
  switch (page.kind) {
    case "subject":
      return {
        pageFamily: "tuition-subject",
        defaultSubject: page.navLabel,
        heading: `Find your ${page.navLabel} learning gaps — free`,
      };
    case "grade": {
      const n = page.slug.replace(/^class-/, "");
      return {
        pageFamily: "tuition-class",
        defaultClass: n,
        heading: `Find your Class ${n} learning gaps — free`,
      };
    }
    case "board":
      return {
        pageFamily: "tuition-board",
        board: page.navLabel,
        heading: `Free ${page.navLabel} learning-gap assessment`,
      };
    default:
      return { pageFamily: "tuition-core" };
  }
}
