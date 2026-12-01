import type { ReactNode } from "react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { FloatingContactButton } from "@/components/layout/FloatingContactButton";
import { AttributionTracker } from "@/components/analytics/AttributionTracker";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { VisitorTracker } from "@/components/analytics/VisitorTracker";

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AnnouncementBar />
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
      <FloatingContactButton />
      {/* Lead attribution (first touch), first-party visitor analytics and
          optional GA4 — marketing pages only, never the logged-in dashboards. */}
      <AttributionTracker />
      <VisitorTracker />
      <GoogleAnalytics />
    </>
  );
}
