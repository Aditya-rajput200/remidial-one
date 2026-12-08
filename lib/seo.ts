import type { Metadata } from "next";
import { keywordsFor } from "@/lib/seo/keywords";
import { ctrCopy, fillCtr } from "@/lib/seo/ctr";
import type { PublicPricing } from "@/lib/plans/publicPricing";

export const SITE_NAME = "Remedial One";
export const SITE_URL = "https://www.remedial-one.in";
export const SITE_TAGLINE = "One Student. One Mentor. One Learning Journey.";
export const SITE_EMAIL = "support@remedial-one.in";
export const SITE_PHONE = "+919334857780";
export const SITE_PHONE_DISPLAY = "+91 93348 57780";
// Support WhatsApp line — deliberately separate from SITE_PHONE above, which
// is the general contact number used for tel: links and JSON-LD.
export const SITE_WHATSAPP = "919135313172";

/** Builds a wa.me deep link that opens a chat with SITE_WHATSAPP, optionally pre-filled. */
export function whatsappHref(message?: string): string {
  const base = `https://wa.me/${SITE_WHATSAPP}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

// Branded 1200x630 social card, generated at app/opengraph-image.tsx. Referenced
// explicitly here (not left to the file convention) because every page's
// openGraph/twitter object below shallow-overrides the root layout's inherited
// metadata — so the image has to be re-attached at this single chokepoint.
const OG_IMAGE = {
  url: `${SITE_URL}/opengraph-image`,
  width: 1200,
  height: 630,
  alt: `${SITE_NAME} — ${SITE_TAGLINE}`,
};

// RSS feed of blog posts (app/(marketing)/blog/feed.xml). Linked from every
// indexable page so Chrome "Follow" / Discover's Following feed can find it.
export const BLOG_FEED_URL = `${SITE_URL}/blog/feed.xml`;

type BuildMetadataInput = {
  title: string;
  description: string;
  path: string;
  /**
   * Live fees for `{price}` placeholders in the CTR copy (lib/seo/ctr.ts),
   * which replaces title/description for the paths it lists. Pages whose copy
   * uses a placeholder pass this from getPublicPricing().
   */
  pricing?: PublicPricing | null;
  noIndex?: boolean;
  // OpenGraph object type. Use "article" for /blog posts and /learn concept
  // pages so social and AI parsers treat them as standalone articles rather
  // than the site itself; everything else stays "website".
  ogType?: "website" | "article";
  /**
   * Absolute URL of a page-specific social image (defaults to the site card).
   * Google Discover needs it ≥1200px wide; pass the real size when known.
   */
  image?: { url: string; alt: string; width?: number; height?: number };
  /** Keyword cluster for <meta name="keywords">; defaults to keywordsFor(path) from lib/seo/keywords.ts. */
  keywords?: string[];
};

export function buildMetadata({
  title: rawTitle,
  description: rawDescription,
  path,
  pricing = null,
  noIndex,
  ogType = "website",
  image,
  keywords,
}: BuildMetadataInput): Metadata {
  const copy = ctrCopy(path);
  const title = fillCtr(copy?.title ?? rawTitle, pricing, { titleCase: true });
  const description = fillCtr(copy?.description ?? rawDescription, pricing);
  const keywordList = keywords ?? keywordsFor(path);
  const url = `${SITE_URL}${path}`;
  const ogImage = image
    ? { url: image.url, width: image.width ?? 1200, height: image.height ?? 630, alt: image.alt }
    : OG_IMAGE;

  // The root layout appends " | Remedial One". Leave it off when the result
  // would pass ~60 characters and be cut off in search results.
  const fitsWithBrand = `${title} | ${SITE_NAME}`.length <= 60;

  return {
    title: fitsWithBrand ? title : { absolute: title },
    description,
    ...(keywordList.length ? { keywords: keywordList } : {}),
    alternates: {
      canonical: url,
      ...(noIndex ? {} : { types: { "application/rss+xml": [{ url: BLOG_FEED_URL, title: `${SITE_NAME} Blog` }] } }),
    },
    openGraph: {
      title: `${title} | ${SITE_NAME}`,
      description,
      url,
      siteName: SITE_NAME,
      type: ogType,
      locale: "en_IN",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${SITE_NAME}`,
      description,
      images: [ogImage.url],
    },
    robots: noIndex
      ? { index: false, follow: false }
      : { index: true, follow: true, ...LARGE_PREVIEW_ROBOTS, googleBot: { index: true, follow: true, ...LARGE_PREVIEW_ROBOTS } },
  };
}

/**
 * Lets Google show large image previews and full snippets. Without
 * max-image-preview:large, Google Discover only shows a small thumbnail (or
 * skips the page) — see docs/seo/google-discover-plan.md.
 */
export const LARGE_PREVIEW_ROBOTS = {
  "max-image-preview": "large",
  "max-snippet": -1,
  "max-video-preview": -1,
} as const;

// Square PNG logo (≥112px) for Organization / Article publisher markup —
// Google uses it in Discover and article rich results.
export const SITE_LOGO = {
  "@type": "ImageObject",
  url: `${SITE_URL}/web-app-manifest-512x512.png`,
  width: 512,
  height: 512,
} as const;

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    url: SITE_URL,
    logo: SITE_LOGO,
    description:
      "Remedial One is a global 1-to-1 personalized learning and mentorship platform that helps students close learning gaps through assessment-led, remedial education with qualified mentors.",
    slogan: SITE_TAGLINE,
    email: SITE_EMAIL,
    telephone: SITE_PHONE,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: SITE_EMAIL,
      telephone: SITE_PHONE,
      areaServed: "IN",
      availableLanguage: ["English", "Hindi"],
    },
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_TAGLINE,
    publisher: {
      "@type": "EducationalOrganization",
      name: SITE_NAME,
    },
  };
}

export function serviceJsonLd(input: {
  name: string;
  description: string;
  path: string;
  areaServed?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    serviceType: input.name,
    name: input.name,
    description: input.description,
    url: `${SITE_URL}${input.path}`,
    provider: {
      "@type": "EducationalOrganization",
      name: SITE_NAME,
      url: SITE_URL,
    },
    areaServed: input.areaServed ?? "Worldwide",
    audience: {
      "@type": "EducationalAudience",
      educationalRole: "student",
    },
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

export function faqJsonLd(faqs: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

/** A schema.org Person for bylines and author pages (E-E-A-T). Undefined fields are dropped by JSON.stringify. */
export type PersonSchemaInput = {
  name: string;
  /** Site-relative author page path, e.g. /blog/authors/jane-doe */
  path?: string | null;
  jobTitle?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  sameAs?: string[];
  knowsAbout?: string[];
  credentials?: string[];
  worksFor?: string | null;
  yearsExperience?: number | null;
};

export function personJsonLd(p: PersonSchemaInput) {
  return {
    "@type": "Person",
    ...(p.path ? { "@id": `${SITE_URL}${p.path}#person`, url: `${SITE_URL}${p.path}` } : {}),
    name: p.name,
    jobTitle: p.jobTitle ?? undefined,
    description: p.description ?? undefined,
    image: p.imageUrl ?? undefined,
    sameAs: p.sameAs?.length ? p.sameAs : undefined,
    knowsAbout: p.knowsAbout?.length ? p.knowsAbout : undefined,
    hasCredential: p.credentials?.length
      ? p.credentials.map((name) => ({ "@type": "EducationalOccupationalCredential", name }))
      : undefined,
    worksFor: p.worksFor ? { "@type": "Organization", name: p.worksFor } : undefined,
    hasOccupation:
      p.jobTitle && p.yearsExperience
        ? {
            "@type": "Occupation",
            name: p.jobTitle,
            experienceRequirements: {
              "@type": "OccupationalExperienceRequirements",
              monthsOfExperience: p.yearsExperience * 12,
            },
          }
        : undefined,
  };
}

export function articleJsonLd(input: {
  title: string;
  description: string;
  path: string;
  authorName: string;
  publishedAt: string;
  updatedAt: string;
  imageUrl?: string | null;
  /** Several crops of the same image (16:9, 4:3, 1:1 — Google's Article/Discover guidance); wins over imageUrl. */
  imageUrls?: string[];
  authorTitle?: string | null;
  authorBio?: string | null;
  /** Richer author entity; when present it replaces authorName/Title/Bio. */
  author?: PersonSchemaInput;
  /** Editor who reviewed the post before publishing. */
  reviewer?: PersonSchemaInput | null;
  section?: string | null;
  keywords?: string[];
  wordCount?: number;
}) {
  const url = `${SITE_URL}${input.path}`;
  const author = input.author ?? {
    name: input.authorName,
    jobTitle: input.authorTitle,
    description: input.authorBio,
  };
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    headline: input.title,
    description: input.description,
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url, ...(input.reviewer ? { reviewedBy: personJsonLd(input.reviewer) } : {}) },
    datePublished: input.publishedAt,
    dateModified: input.updatedAt,
    image: input.imageUrls?.length ? input.imageUrls : (input.imageUrl ?? undefined),
    inLanguage: "en-IN",
    articleSection: input.section ?? undefined,
    keywords: input.keywords?.length ? input.keywords.join(", ") : undefined,
    wordCount: input.wordCount,
    author: personJsonLd(author),
    publisher: { "@type": "EducationalOrganization", "@id": ORGANIZATION_ID, name: SITE_NAME, url: SITE_URL, logo: SITE_LOGO },
    isAccessibleForFree: true,
    audience: [
      { "@type": "EducationalAudience", educationalRole: "parent" },
      { "@type": "EducationalAudience", educationalRole: "student" },
    ],
  };
}

/** Author page: ProfilePage whose main entity is the writer. */
export function profilePageJsonLd(input: { path: string; person: PersonSchemaInput; dateModified?: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: `${SITE_URL}${input.path}`,
    dateModified: input.dateModified,
    mainEntity: personJsonLd({ ...input.person, path: input.path }),
  };
}

export function courseJsonLd(input: {
  name: string;
  description: string;
  path: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    name: input.name,
    description: input.description,
    url: `${SITE_URL}${input.path}`,
    provider: {
      "@type": "EducationalOrganization",
      name: SITE_NAME,
      sameAs: SITE_URL,
    },
  };
}

// Concept / "answer" pages in /learn are educational articles. Publisher-owned,
// mentor-reviewed content — the author defaults to the organisation so we never
// assert a named person we can't stand behind (E-E-A-T without fabrication).
export function learnArticleJsonLd(input: {
  title: string;
  description: string;
  path: string;
  publishedAt: string;
  updatedAt: string;
  /** 16:9 / 4:3 / 1:1 preview images (≥1200px wide) for Discover. */
  imageUrls?: string[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.title,
    description: input.description,
    url: `${SITE_URL}${input.path}`,
    mainEntityOfPage: `${SITE_URL}${input.path}`,
    datePublished: input.publishedAt,
    dateModified: input.updatedAt,
    image: input.imageUrls?.length ? input.imageUrls : undefined,
    author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    publisher: {
      "@type": "EducationalOrganization",
      "@id": ORGANIZATION_ID,
      name: SITE_NAME,
      url: SITE_URL,
      logo: SITE_LOGO,
    },
    about: { "@type": "EducationalAudience", educationalRole: "student" },
    isAccessibleForFree: true,
  };
}

// Step-by-step "how to convert…" pages get HowTo markup so the numbered method
// is eligible for rich results.
export function howToJsonLd(input: {
  name: string;
  description: string;
  path: string;
  steps: string[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: input.name,
    description: input.description,
    url: `${SITE_URL}${input.path}`,
    step: input.steps.map((text, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      text,
    })),
  };
}

// A single self-contained Q&A (the concept page's direct answer). Kept distinct
// from FAQPage, which is reserved for the multi-question FAQ block.
export function qaPageJsonLd(input: { question: string; answer: string; path: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "QAPage",
    mainEntity: {
      "@type": "Question",
      name: input.question,
      url: `${SITE_URL}${input.path}`,
      acceptedAnswer: { "@type": "Answer", text: input.answer },
    },
  };
}

// Hub / listing pages (a /learn subject index, the service index) expose their
// child links as an ordered ItemList so crawlers see the cluster structure.
export function itemListJsonLd(input: {
  name: string;
  items: { name: string; path: string }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: input.name,
    itemListElement: input.items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: `${SITE_URL}${item.path}`,
    })),
  };
}

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;

/**
 * One connected JSON-LD @graph for a content-rich service page: WebPage
 * (with speakable answer, keywords, citations and primary image), Service and,
 * when the page shows FAQs, FAQPage. Every value must mirror visible content —
 * no prices, ratings or reviews (we publish none). BreadcrumbList is emitted
 * separately by <Breadcrumbs>.
 */
export function servicePageGraph(input: {
  path: string;
  title: string;
  description: string;
  serviceName: string;
  serviceType: string;
  dateModified: string;
  keywords: string[];
  about: string[];
  image?: string;
  areaServed?: { type: "City" | "Country"; name: string; state?: string };
  educationalLevel?: string;
  citations?: { name: string; url: string }[];
  faqs?: { question: string; answer: string }[];
}) {
  const url = `${SITE_URL}${input.path}`;
  const areaServed = input.areaServed
    ? {
        "@type": input.areaServed.type,
        name: input.areaServed.name,
        ...(input.areaServed.state ? { containedInPlace: { "@type": "State", name: input.areaServed.state } } : {}),
      }
    : { "@type": "Country", name: "India" };

  const graph: Record<string, unknown>[] = [
    {
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: input.title,
      description: input.description,
      inLanguage: "en-IN",
      dateModified: input.dateModified,
      isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: SITE_NAME, url: SITE_URL },
      about: input.about.map((name) => ({ "@type": "Thing", name })),
      keywords: input.keywords.join(", "),
      mainEntity: { "@id": `${url}#service` },
      speakable: { "@type": "SpeakableSpecification", cssSelector: ["h1", "[data-speakable]"] },
      ...(input.image ? { primaryImageOfPage: { "@type": "ImageObject", url: input.image, width: 1200, height: 630 } } : {}),
      ...(input.citations?.length
        ? { citation: input.citations.map((c) => ({ "@type": "CreativeWork", name: c.name, url: c.url })) }
        : {}),
    },
    {
      "@type": "Service",
      "@id": `${url}#service`,
      name: input.serviceName,
      serviceType: input.serviceType,
      description: input.description,
      url,
      provider: { "@type": "EducationalOrganization", "@id": ORGANIZATION_ID, name: SITE_NAME, url: SITE_URL },
      areaServed,
      availableChannel: { "@type": "ServiceChannel", serviceUrl: url, name: "Live online 1-to-1 sessions" },
      audience: {
        "@type": "EducationalAudience",
        educationalRole: "student",
        ...(input.educationalLevel ? { audienceType: input.educationalLevel } : {}),
      },
    },
  ];

  if (input.faqs?.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      mainEntity: input.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
    });
  }

  return { "@context": "https://schema.org", "@graph": graph };
}
