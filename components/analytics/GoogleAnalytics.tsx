import Script from "next/script";

// GA4 loader. Off unless NEXT_PUBLIC_GA_MEASUREMENT_ID is set, so no analytics
// provider is introduced silently. Loaded afterInteractive so it never competes
// with page content for LCP. Conversion events come from lib/analytics/events.ts.
export function GoogleAnalytics() {
  const id = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  if (!id || !/^G-[A-Z0-9]+$/.test(id)) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${id}');`}
      </Script>
    </>
  );
}
