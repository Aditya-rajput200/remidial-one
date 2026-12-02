import { BLOG_AUTHOR } from "@/lib/content/blogAuthor";
import type { PersonSchemaInput } from "@/lib/seo";

/**
 * One place that decides who a blog post is "by" — used by the post page
 * (byline, author box, Person JSON-LD), the listing cards and author pages.
 *
 *  - Approved guest writer  -> their WriterProfile (full E-E-A-T bio, linked author page)
 *  - AI-pipeline post       -> the named editorial author (lib/content/blogAuthor.ts)
 *  - Staff-written post     -> the staff User's name
 *
 * A suspended writer keeps their name on posts already published, but loses
 * the author page link.
 */

/** Prisma `select` for BlogPost.author that carries everything resolveByline needs. */
export const BYLINE_AUTHOR_SELECT = {
  name: true,
  avatarUrl: true,
  writerProfile: {
    select: {
      status: true,
      slug: true,
      displayName: true,
      headline: true,
      bio: true,
      avatarUrl: true,
      jobTitle: true,
      organization: true,
      location: true,
      yearsExperience: true,
      expertise: true,
      credentials: true,
      websiteUrl: true,
      linkedinUrl: true,
      twitterUrl: true,
      youtubeUrl: true,
      instagramUrl: true,
    },
  },
} as const;

type WriterProfileFields = {
  status: string;
  slug: string;
  displayName: string;
  headline: string;
  bio: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  organization: string | null;
  location: string | null;
  yearsExperience: number | null;
  expertise: string[];
  credentials: string[];
  websiteUrl: string | null;
  linkedinUrl: string | null;
  twitterUrl: string | null;
  youtubeUrl: string | null;
  instagramUrl: string | null;
};

export type BylineAuthor = {
  name: string;
  avatarUrl: string | null;
  writerProfile?: WriterProfileFields | null;
};

export type SocialLink = { label: string; href: string };

export type Byline = {
  kind: "writer" | "editorial" | "staff";
  name: string;
  /** Site-relative author page, when one exists. */
  path: string | null;
  avatarUrl: string | null;
  headline: string | null;
  bio: string | null;
  jobTitle: string | null;
  organization: string | null;
  location: string | null;
  yearsExperience: number | null;
  expertise: string[];
  credentials: string[];
  links: SocialLink[];
};

export function writerSocialLinks(p: Partial<WriterProfileFields>): SocialLink[] {
  const links: SocialLink[] = [];
  if (p.linkedinUrl) links.push({ label: "LinkedIn", href: p.linkedinUrl });
  if (p.twitterUrl) links.push({ label: "X (Twitter)", href: p.twitterUrl });
  if (p.youtubeUrl) links.push({ label: "YouTube", href: p.youtubeUrl });
  if (p.instagramUrl) links.push({ label: "Instagram", href: p.instagramUrl });
  if (p.websiteUrl) links.push({ label: "Website", href: p.websiteUrl });
  return links;
}

export function writerProfileToByline(p: WriterProfileFields, fallbackAvatar: string | null = null): Byline {
  return {
    kind: "writer",
    name: p.displayName,
    path: p.status === "APPROVED" ? `/blog/authors/${p.slug}` : null,
    avatarUrl: p.avatarUrl ?? fallbackAvatar,
    headline: p.headline,
    bio: p.bio,
    jobTitle: p.jobTitle,
    organization: p.organization,
    location: p.location,
    yearsExperience: p.yearsExperience,
    expertise: p.expertise,
    credentials: p.credentials,
    links: writerSocialLinks(p),
  };
}

export function resolveByline(post: { author: BylineAuthor; aiDraft?: { id: string } | null }): Byline {
  const wp = post.author.writerProfile;
  if (wp) return writerProfileToByline(wp, post.author.avatarUrl);

  const empty = {
    path: null,
    organization: null,
    location: null,
    yearsExperience: null,
    expertise: [] as string[],
    credentials: [] as string[],
    links: [] as SocialLink[],
  };

  if (post.aiDraft) {
    return {
      ...empty,
      kind: "editorial",
      name: BLOG_AUTHOR.name,
      avatarUrl: BLOG_AUTHOR.avatarUrl,
      headline: BLOG_AUTHOR.title,
      jobTitle: BLOG_AUTHOR.title,
      bio: BLOG_AUTHOR.bio,
    };
  }

  return {
    ...empty,
    kind: "staff",
    name: post.author.name,
    avatarUrl: post.author.avatarUrl,
    headline: "Remedial One editorial team",
    jobTitle: null,
    bio: null,
  };
}

export function bylineToPerson(b: Byline): PersonSchemaInput {
  return {
    name: b.name,
    path: b.path,
    jobTitle: b.jobTitle ?? b.headline,
    description: b.bio,
    imageUrl: b.avatarUrl,
    sameAs: b.links.map((l) => l.href),
    knowsAbout: b.expertise,
    credentials: b.credentials,
    worksFor: b.organization,
    yearsExperience: b.yearsExperience,
  };
}
