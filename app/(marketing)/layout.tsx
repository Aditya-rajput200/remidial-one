import type { ReactNode } from "react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { FloatingContactButton } from "@/components/layout/FloatingContactButton";
import { AttributionTracker } from "@/components/analytics/AttributionTracker";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AnnouncementBar />
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
      <FloatingContactButton />
      {/* Lead attribution (first touch) + optional GA4 — marketing pages only,
          never the logged-in dashboards. */}
      <AttributionTracker />
      <GoogleAnalytics />
    </>
  );
}
