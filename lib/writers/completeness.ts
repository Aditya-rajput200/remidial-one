// Client-safe. Scores how much E-E-A-T evidence a writer profile carries,
// so the studio can tell writers exactly what to add. Each check maps to a
// signal readers and search engines look for on an author bio.

export type ProfileForScore = {
  avatarUrl?: string | null;
  headline?: string | null;
  bio?: string | null;
  jobTitle?: string | null;
  organization?: string | null;
  yearsExperience?: number | null;
  expertise?: string[];
  credentials?: string[];
  linkedinUrl?: string | null;
  websiteUrl?: string | null;
  twitterUrl?: string | null;
  youtubeUrl?: string | null;
  instagramUrl?: string | null;
};

export type ProfileCheck = { key: string; label: string; why: string; done: boolean };

export function profileChecks(p: ProfileForScore): ProfileCheck[] {
  const links = [p.linkedinUrl, p.websiteUrl, p.twitterUrl, p.youtubeUrl, p.instagramUrl].filter(Boolean);
  return [
    { key: "photo", label: "Real profile photo", why: "A face makes the byline accountable.", done: Boolean(p.avatarUrl) },
    {
      key: "headline",
      label: "Specific headline",
      why: "Say what you teach and for how long, e.g. “Physics teacher, 8 yrs CBSE 11–12”.",
      done: (p.headline?.trim().length ?? 0) >= 20,
    },
    {
      key: "bio",
      label: "Detailed intro (300+ characters)",
      why: "Explain your first-hand experience with the topics you write about.",
      done: (p.bio?.trim().length ?? 0) >= 300,
    },
    {
      key: "role",
      label: "Current role or school",
      why: "Shows where your experience comes from.",
      done: Boolean(p.jobTitle?.trim() || p.organization?.trim()),
    },
    { key: "experience", label: "Years of experience", why: "Quantifies expertise.", done: Boolean(p.yearsExperience) },
    {
      key: "credentials",
      label: "At least one qualification",
      why: "Degrees, B.Ed., certifications — verifiable expertise.",
      done: (p.credentials?.length ?? 0) >= 1,
    },
    {
      key: "expertise",
      label: "2+ topics you write about",
      why: "Tells readers what you're an authority on.",
      done: (p.expertise?.length ?? 0) >= 2,
    },
    {
      key: "links",
      label: "A public profile link (LinkedIn ideal)",
      why: "Lets readers verify you're a real person.",
      done: links.length >= 1,
    },
  ];
}

export function profileScore(p: ProfileForScore): number {
  const checks = profileChecks(p);
  return Math.round((checks.filter((c) => c.done).length / checks.length) * 100);
}
