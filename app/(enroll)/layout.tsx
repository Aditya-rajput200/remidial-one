import type { ReactNode } from "react";
import { AttributionTracker } from "@/components/analytics/AttributionTracker";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { VisitorTracker } from "@/components/analytics/VisitorTracker";

/**
 * The enrollment funnel (/enroll, /enroll/demo/[id]) is a focused, phone-first
 * flow — most visitors arrive by scanning the brochure QR — so it has no site
 * header, footer or floating contact button. Attribution and analytics stay,
 * exactly as on the marketing pages.
 */
export default function EnrollLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <main className="flex-1 bg-surface">{children}</main>
      <AttributionTracker />
      <VisitorTracker />
      <GoogleAnalytics />
    </>
  );
}
