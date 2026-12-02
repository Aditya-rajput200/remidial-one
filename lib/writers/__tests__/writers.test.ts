import { describe, expect, it } from "vitest";
import { addHeadingAnchors } from "@/lib/blog/headings";
import { resolveByline, bylineToPerson } from "@/lib/blog/byline";
import { profileChecks, profileScore } from "@/lib/writers/completeness";
import { writerProfileSchema, writerReviewSchema } from "@/lib/validation/writer";
import { safeWriterNext } from "@/lib/auth/google";
import { personJsonLd } from "@/lib/seo";
import { BLOG_AUTHOR } from "@/lib/content/blogAuthor";

const writerProfile = {
  status: "APPROVED",
  slug: "priya-sharma",
  displayName: "Priya Sharma",
  headline: "Maths teacher, 9 years CBSE Class 9–12",
  bio: "I teach maths.",
  avatarUrl: null,
  jobTitle: "Senior Maths Teacher",
  organization: "Delhi Public School",
  location: "Pune",
  yearsExperience: 9,
  expertise: ["CBSE Class 10 Maths", "Algebra"],
  credentials: ["M.Sc. Mathematics, University of Delhi (2014)"],
  websiteUrl: null,
  linkedinUrl: "https://www.linkedin.com/in/priya",
  twitterUrl: null,
  youtubeUrl: null,
  instagramUrl: null,
};

describe("addHeadingAnchors", () => {
  it("adds unique ids to h2/h3 and builds a TOC", () => {
    const { html, toc } = addHeadingAnchors(
      "<p>x</p><h2>Why <b>Algebra</b> &amp; you</h2><h3>Step 1</h3><h2>Why Algebra &amp; you</h2><h4>skip</h4>",
    );
    expect(toc.map((t) => [t.level, t.text])).toEqual([
      [2, "Why Algebra & you"],
      [3, "Step 1"],
      [2, "Why Algebra & you"],
    ]);
    expect(toc[0].id).not.toEqual(toc[2].id);
    expect(html).toContain(`<h2 id="${toc[0].id}">Why <b>Algebra</b> &amp; you</h2>`);
    expect(html).toContain("<h4>skip</h4>");
  });

  it("leaves empty headings alone", () => {
    expect(addHeadingAnchors("<h2>  </h2>").toc).toEqual([]);
  });
});

describe("resolveByline", () => {
  it("uses an approved writer profile with an author page", () => {
    const b = resolveByline({ author: { name: "priya g", avatarUrl: "https://lh3.googleusercontent.com/a", writerProfile } });
    expect(b.kind).toBe("writer");
    expect(b.name).toBe("Priya Sharma");
    expect(b.path).toBe("/blog/authors/priya-sharma");
    expect(b.avatarUrl).toBe("https://lh3.googleusercontent.com/a"); // falls back to the Google photo
    expect(b.links).toEqual([{ label: "LinkedIn", href: "https://www.linkedin.com/in/priya" }]);
  });

  it("drops the author page link for a suspended writer", () => {
    const b = resolveByline({ author: { name: "x", avatarUrl: null, writerProfile: { ...writerProfile, status: "SUSPENDED" } } });
    expect(b.path).toBeNull();
    expect(b.name).toBe("Priya Sharma");
  });

  it("credits AI-pipeline posts to the editorial author, staff posts to the staff user", () => {
    expect(resolveByline({ author: { name: "Admin", avatarUrl: null }, aiDraft: { id: "d1" } }).name).toBe(BLOG_AUTHOR.name);
    const staff = resolveByline({ author: { name: "Rahul", avatarUrl: null }, aiDraft: null });
    expect(staff.kind).toBe("staff");
    expect(staff.name).toBe("Rahul");
  });

  it("maps to a Person schema with sameAs, knowsAbout and credentials", () => {
    const person = personJsonLd(bylineToPerson(resolveByline({ author: { name: "", avatarUrl: null, writerProfile } })));
    expect(person.url).toBe("https://www.remedial-one.in/blog/authors/priya-sharma");
    expect(person.sameAs).toEqual(["https://www.linkedin.com/in/priya"]);
    expect(person.knowsAbout).toEqual(writerProfile.expertise);
    expect(person.hasCredential?.[0]).toMatchObject({ name: writerProfile.credentials[0] });
    expect(person.worksFor).toMatchObject({ name: "Delhi Public School" });
  });
});

describe("profile completeness", () => {
  it("scores 0 for an empty profile and 100 when every signal is present", () => {
    expect(profileScore({})).toBe(0);
    expect(
      profileScore({
        ...writerProfile,
        avatarUrl: "https://x.public.blob.vercel-storage.com/a.png",
        bio: "x".repeat(300),
      }),
    ).toBe(100);
    expect(profileChecks({}).every((c) => !c.done)).toBe(true);
  });
});

describe("writer validation", () => {
  const valid = {
    displayName: "Priya Sharma",
    headline: "Maths teacher, 9 years CBSE",
    bio: "b".repeat(160),
    expertise: ["Algebra"],
    linkedinUrl: "",
    yearsExperience: null,
  };

  it("accepts a minimal application and normalises empty links to null", () => {
    const parsed = writerProfileSchema.parse(valid);
    expect(parsed.linkedinUrl).toBeNull();
    expect(parsed.yearsExperience).toBeNull();
  });

  it("rejects non-https links, thin bios and missing expertise", () => {
    expect(writerProfileSchema.safeParse({ ...valid, linkedinUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(writerProfileSchema.safeParse({ ...valid, linkedinUrl: "http://linkedin.com/x" }).success).toBe(false);
    expect(writerProfileSchema.safeParse({ ...valid, bio: "too short" }).success).toBe(false);
    expect(writerProfileSchema.safeParse({ ...valid, expertise: [] }).success).toBe(false);
  });

  it("requires a reason to reject or suspend", () => {
    expect(writerReviewSchema.safeParse({ action: "reject" }).success).toBe(false);
    expect(writerReviewSchema.safeParse({ action: "reject", reason: "Add your qualifications" }).success).toBe(true);
    expect(writerReviewSchema.safeParse({ action: "approve" }).success).toBe(true);
  });
});

describe("safeWriterNext", () => {
  it("only allows same-site /write paths after Google sign-in", () => {
    expect(safeWriterNext("/write/dashboard")).toBe("/write/dashboard");
    expect(safeWriterNext("https://evil.example")).toBe("/write");
    expect(safeWriterNext("//evil.example/write")).toBe("/write");
    expect(safeWriterNext("/admin")).toBe("/write");
    expect(safeWriterNext(null)).toBe("/write");
  });
});
