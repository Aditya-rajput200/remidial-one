import type { Metadata } from "next";
import { Geist, Caveat } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "@/lib/auth/SessionProvider";
import { JsonLd } from "@/components/ui/JsonLd";
import { Toaster } from "@/components/ui/Toaster";
import { ThemeController } from "@/components/theme/ThemeController";
import { THEME_INIT_SCRIPT } from "@/lib/theme/theme";
import { LARGE_PREVIEW_ROBOTS, SITE_NAME, SITE_TAGLINE, SITE_URL, organizationJsonLd, websiteJsonLd } from "@/lib/seo";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

// Handwritten accent for the hero's third headline line only — referenced
// directly as `font-[family-name:var(--font-script)]`, not wired into the
// shared --font-sans token, so it never touches body/UI text.
const caveat = Caveat({
  variable: "--font-script",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — ${SITE_TAGLINE}`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Remedial One is a global 1-to-1 personalized learning platform that identifies learning gaps through assessment and connects students with qualified mentors for remedial education, exam preparation, and skills beyond the classroom.",
  // Preview-size directives only (no index/follow) so pages that skip
  // buildMetadata still allow large images in Search / Google Discover.
  robots: { ...LARGE_PREVIEW_ROBOTS, googleBot: LARGE_PREVIEW_ROBOTS },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the inline theme script may add `dark` to
    // <html> before React hydrates (dashboards only — see lib/theme/theme.ts).
    <html lang="en" className={`${geist.variable} ${caveat.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-white text-ink">
        <JsonLd data={organizationJsonLd()} />
        <JsonLd data={websiteJsonLd()} />
        <SessionProvider>{children}</SessionProvider>
        <Toaster />
        <ThemeController />
      </body>
    </html>
  );
}
