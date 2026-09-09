// The named, credentialed author for AI-assisted blog posts. A stated person
// with a role reads as accountable (an E-E-A-T signal); a generic "Admin"
// byline reads as a content farm. Used for the on-page byline AND the
// Person JSON-LD on posts that came from the AI pipeline
// (app/(marketing)/blog/[slug]/page.tsx). Manually authored posts keep their
// real User author.

export const BLOG_AUTHOR = {
  name: "Aditya",
  title: "Content Lead, Remedial One",
  bio: "Aditya writes about CBSE and ICSE curriculum, exam strategy, and online tutoring for the Remedial One editorial team.",
  // Add a real headshot at /public/authors/aditya.jpg and set this to
  // "/authors/aditya.jpg". Until then the Avatar component shows initials.
  avatarUrl: null as string | null,
} as const;
