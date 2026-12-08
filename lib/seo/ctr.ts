import type { PublicPricing } from "@/lib/plans/publicPricing";
import { formatRate } from "@/lib/plans/shared";

// Click-through copy: the <title>, meta description and H1 people see in
// Google, written to earn the click (Dec 2026 CTR pass). One place to edit.
//
// Rules this file follows:
// - The primary keyword leads the title; one or two hooks at most: a real
//   number (the live fee, Classes 3–12), the academic session, a benefit or a
//   comparison. Nothing the page can't back up: no score promises, no
//   "best", no "free demo" (demos are paid).
// - The year is the school session ("2026-27") or the 2027 board exams, so it
//   stays true until the session ends, not just until 31 December.
// - Fees are never typed: `{price}` / `{price:N}` are filled from /admin/plans
//   (lowest hourly fee across plans, overall or for Class N). Without pricing
//   data they become neutral wording.
// - Titles past ~60 characters drop the " | Remedial One" suffix automatically
//   (see buildMetadata), so the keyword is never cut off.

export type CtrCopy = { title: string; description: string; h1?: string };

const SESSION = "2026-27";
const BOARDS_YEAR = "2027";

const cls = (n: number, h1: string, title?: string): CtrCopy => ({
  title: title ?? `Class ${n} Online Tuition (${SESSION}): 1-to-1 {price:${n}}`,
  h1,
  description: `Class ${n} online tuition with one mentor, matched to your child's board. A free gap assessment shows which chapters need work first. Fees {price:${n}}.`,
});

const COPY: Record<string, CtrCopy> = {
  "/": {
    title: "1-to-1 Online Tuition for Classes 3–12",
    description:
      "A free gap assessment finds the chapters your child is missing; a matched mentor then teaches them 1-to-1. Classes 3–12, all boards. Book a free call.",
  },
  "/online-tuition": {
    title: "Online Tuition for Classes 3–12: 1-to-1 Tutor {price}",
    h1: "Online Tuition for Classes 3–12: One Student, One Mentor, Every Session",
    description:
      "No batch, no shared pace. A free gap assessment finds the weak chapters, then a mentor teaches 1-to-1: CBSE, ICSE, IGCSE, IB, State. Fees {price}.",
  },
  "/one-to-one-tuition": {
    title: "One to One Online Tuition: Your Own Tutor {price}",
    h1: "One-to-One Online Tuition: Every Minute Spent on Your Child",
    description:
      "In a batch of 30 your child gets a minute of attention; here they get the hour. A personal tutor for Classes 3–12, matched by subject. Fees {price}.",
  },
  "/remedial-classes": {
    title: "Remedial Classes Online: Find the Gap, Then Fix It 1-to-1",
    description:
      "Struggling in maths or science? A free assessment finds the earlier concept that broke; a 1-to-1 mentor rebuilds it. Classes 3–12. Fees {price}.",
  },

  // --- Subjects ---
  "/online-tuition/maths": {
    title: "Online Maths Tuition: 1-to-1 Maths Tutor {price}",
    h1: "Online Maths Tuition That Finds the Missing Step First",
    description:
      "Most lost maths marks trace back to one earlier concept. A free assessment finds it; a 1-to-1 tutor fixes it. Classes 3–12, every board. Fees {price}.",
  },
  "/online-tuition/physics": {
    title: "Online Physics Tuition: 1-to-1 Tutor {price}",
    h1: "Online Physics Tuition: Concepts First, Then the Numericals",
    description:
      "Numericals get easier once the concept is clear. A 1-to-1 tutor explains the idea, then practises board-style problems. Classes 9–12. Fees {price}.",
  },
  "/online-tuition/chemistry": {
    title: "Online Chemistry Tuition: 1-to-1 Tutor {price}",
    h1: "Online Chemistry Tuition: Equations, Reactions and Numericals, 1-to-1",
    description:
      "Balancing equations, mole concept, organic reactions: a 1-to-1 tutor works through the hardest chapters step by step. Classes 9–12. Fees {price}.",
  },
  "/online-tuition/biology": {
    title: "Online Biology Tuition: 1-to-1 Tutor {price}",
    h1: "Online Biology Tuition: Diagrams, Terms and Long Answers, 1-to-1",
    description:
      "Biology marks come from clear diagrams, exact terms and well-built long answers. A 1-to-1 tutor practises all three. Classes 9–12. Fees {price}.",
  },
  "/online-tuition/english": {
    title: "Online English Tuition: 1-to-1 Grammar & Writing Tutor",
    h1: "Online English Tuition: Grammar, Writing and Literature, 1-to-1",
    description:
      "Better grammar, clearer writing and confident literature answers, with a 1-to-1 tutor who marks every piece of writing. Classes 3–12. Fees {price}.",
  },
  "/online-tuition/science": {
    title: "Online Science Tuition: 1-to-1 Science Tutor {price}",
    h1: "Online Science Tuition: Physics, Chemistry and Biology Made Clear",
    description:
      "One tutor for all three sciences, teaching your child's own textbook chapter by chapter, with diagrams and numericals live. Classes 5–10. Fees {price}.",
  },
  "/online-tuition/computer-science": {
    title: "Online Computer Science Tuition: 1-to-1 Coding Tutor",
    h1: "Online Computer Science Tuition: Programming, Logic and Board Practicals",
    description:
      "Write the program, not just read it. A 1-to-1 tutor teaches logic and board practicals for CBSE, ICSE and ISC computer science. Fees {price}.",
  },
  "/online-tuition/social-science": {
    title: "Online Social Science Tuition: 1-to-1 Tutor {price}",
    h1: "Online Social Science Tuition: History, Geography and Civics That Stick",
    description:
      "Maps, dates and long answers made manageable: a 1-to-1 tutor teaches history, geography, civics and economics from your own book. Fees {price}.",
  },

  // --- Classes ---
  "/online-tuition/class-3": cls(3, "Online Tuition for Class 3: Strong Basics, One Child at a Time"),
  "/online-tuition/class-4": cls(4, "Online Tuition for Class 4: Strong Basics, One Child at a Time"),
  "/online-tuition/class-5": cls(5, "Online Tuition for Class 5: Get Ready for Middle School"),
  "/online-tuition/class-6": cls(6, "Online Tuition for Class 6: Close the Gaps Before They Grow"),
  "/online-tuition/class-7": cls(7, "Online Tuition for Class 7: Close the Gaps Before Class 9"),
  "/online-tuition/class-8": cls(8, "Online Tuition for Class 8: Get Ready for the Class 9 Jump"),
  "/online-tuition/class-9": cls(9, "Online Tuition for Class 9: Build the Base Class 10 Depends On", `Class 9 Online Tuition (${SESSION}): CBSE & ICSE, 1-to-1`),
  "/online-tuition/class-10": {
    title: `Online Tuition for Class 10 CBSE & ICSE – ${BOARDS_YEAR} Boards`,
    h1: "Online Tuition for Class 10 (CBSE & ICSE): Board-Year Prep, 1-to-1",
    description: `Preparing for the ${BOARDS_YEAR} Class 10 boards? A 1-to-1 tutor for maths, science and every subject, with board-style practice and feedback. Fees {price:10}.`,
  },
  "/online-tuition/class-11": cls(11, "Online Tuition for Class 11: Get Through the Biggest Jump in School"),
  "/online-tuition/class-12": {
    title: `Online Tuition for Class 12 – ${BOARDS_YEAR} Board Prep, 1-to-1`,
    h1: "Online Tuition for Class 12: Board Prep That Also Builds the Entrance Base",
    description: `Ready for the ${BOARDS_YEAR} Class 12 boards? A 1-to-1 tutor for PCM, biology or CS, with past papers and the base JEE, NEET and CUET build on. Fees {price:12}.`,
  },

  // --- Boards ---
  "/online-tuition/cbse": {
    title: `CBSE Online Tuition (${SESSION}): NCERT-Based, 1-to-1`,
    h1: "CBSE Online Tuition: NCERT Chapters and Competency Questions, 1-to-1",
    description: `Taught from the NCERT chapter your child's school is on, with the case-based and competency questions CBSE papers now ask. Classes 3–12. Fees {price}.`,
  },
  "/online-tuition/icse": {
    title: "ICSE Online Tuition: 1-to-1 Help for Long-Answer Marks",
    h1: "ICSE & ISC Online Tuition: Write the Answers Examiners Reward",
    description:
      "ICSE and ISC papers reward full, well-structured answers. A 1-to-1 tutor teaches the content and the answer-writing, subject by subject. Fees {price}.",
  },
  "/online-tuition/igcse": {
    title: "IGCSE Online Tuition: 1-to-1 Tutor for Core & Extended",
    h1: "IGCSE Online Tuition: 1-to-1 Help With Cambridge Papers",
    description:
      "Cambridge IGCSE maths, sciences and English, taught 1-to-1 for Core or Extended, with past papers and the command words examiners use. Fees {price}.",
  },
  "/online-tuition/ib": {
    title: "IB Online Tuition: 1-to-1 Tutor {price}",
    h1: "IB Online Tuition: 1-to-1 Support for IB Subjects",
    description:
      "A 1-to-1 IB tutor who follows your own course and assessment style, so sessions match what school teaches. Fees {price}. Book a free counselling call.",
  },
  "/online-tuition/state-board": {
    title: "State Board Online Tuition: 1-to-1, From Your Own Textbooks",
    h1: "State Board Online Tuition: Taught From Your Board's Own Textbooks",
    description:
      "Maharashtra, Karnataka, Tamil Nadu, UP, Bihar and other state boards: a 1-to-1 tutor teaches from your own textbook, in English or Hindi. Fees {price}.",
  },

  // --- Conversion and hub pages (no fee placeholders: these pages build metadata without pricing) ---
  "/book-counselling": {
    title: "Book a Free Counselling Call: Plan Your Child's Tuition",
    description:
      "Talk to a counsellor about your child's class, board and weak subjects; get a clear plan, fees and timings. Free, no obligation. Book in under a minute.",
  },
  "/learning-gap-assessment": {
    title: "Free Learning Gap Assessment: See Which Chapters Need Work",
    description:
      "Marks show something is wrong; a topic-level assessment shows exactly what: which chapters, and which earlier concepts beneath them, need help. Free.",
  },
  "/mentors": {
    title: "Online Tutors & Mentors: Verified, 1-to-1, Every Subject",
    description:
      "Every mentor passes a subject check, interview, scored demo lesson and tech check before teaching. Browse by subject, then book a call to get matched.",
  },
  "/become-a-mentor": {
    title: "Become an Online Tutor: Teach 1-to-1 From Home",
    description:
      "Teach one student at a time, online, on your own schedule. Apply in minutes; we review your subjects, interview you and score a demo lesson.",
  },
  "/faq": {
    title: "FAQ: Fees, Demo Classes, Mentors & Timings Answered",
    description:
      "How much does it cost, how is a mentor chosen, what happens in a demo class, what timings are available? Straight answers to the questions parents ask most.",
  },
  "/blog": {
    title: "Parent & Student Guides: Tuition, Exams and Study Tips",
    description:
      "Practical guides for parents and students: choosing a tutor, closing learning gaps, preparing for board exams and getting more out of every study hour.",
  },
  "/learn": {
    title: "Free Study Notes: Maths, Physics, Chemistry & English",
    description:
      "Answer-first notes for what students search most: squares and cubes tables, prime numbers, formulas, conversions and grammar, each explained step by step. Free.",
  },
  "/personalized-learning": {
    title: "Personalized Learning: A Plan Built From Your Child's Gaps",
    description:
      "Not a fixed course: an assessment finds the gaps, a mentor builds the plan around them, and progress is tracked topic by topic. One student, one mentor.",
  },
  "/skills": {
    title: "Skills Classes for Students: Speaking, Confidence & More",
    description:
      "1-to-1 mentoring in public speaking, confidence, critical thinking, leadership, creativity and life skills, with small, structured practice every session.",
  },
  "/classes/classes-5-8": {
    title: "Classes 3–8 Tuition: Strong Foundations, 1-to-1 Online",
    description:
      "The years where basics are built. One mentor per child for reading, number sense, maths and science, so nothing is shaky before Class 9.",
  },
  "/classes/classes-9-10": {
    title: "Classes 9–10 Tuition: Board-Ready Concepts, 1-to-1 Online",
    description:
      "Close gaps early and build real understanding before the Class 10 boards, with a 1-to-1 mentor who follows your child's own syllabus.",
  },
  "/classes/classes-11-12": {
    title: "Classes 11–12 Tuition: Boards and Entrance Base, 1-to-1",
    description:
      "Harder concepts, higher stakes: a 1-to-1 mentor for physics, chemistry, maths, biology or CS, covering the board syllabus and the entrance-exam base.",
  },
};

export function ctrCopy(path: string): CtrCopy | undefined {
  return COPY[path];
}

/** H1 for a page: the CTR copy's H1 when it has one, else the page's own. */
export function ctrH1(path: string, fallback: string): string {
  return COPY[path]?.h1 ?? fallback;
}

function lowestFee(pricing: PublicPricing | null, classN?: number): string | null {
  const fees = (pricing?.plans ?? []).flatMap((p) => p.fees).filter((f) => classN == null || (f.gradeFrom <= classN && classN <= f.gradeTo));
  if (fees.length === 0) return null;
  const min = fees.reduce((a, b) => (b.rateMinor < a.rateMinor ? b : a));
  return formatRate({ rateMinor: min.rateMinor, rateMaxMinor: null, currency: min.currency });
}

/**
 * `{price}` → "from ₹500/hr" (lowest hourly fee on any plan),
 * `{price:N}` → the same for Class N. Without pricing data titles drop the
 * fee and descriptions read "listed upfront".
 */
export function fillCtr(text: string, pricing: PublicPricing | null, opts: { titleCase?: boolean } = {}): string {
  // Without pricing a title just drops the fee; a description says "listed upfront".
  const out = text.replace(/\{price(?::(\d+))?\}/g, (_m, n?: string) => {
    const fee = lowestFee(pricing, n ? Number(n) : undefined);
    return fee ? `from ${fee}/hr` : opts.titleCase ? "" : "listed upfront";
  });
  return opts.titleCase ? out.replace(/[\s,:–-]+$/, "").replace(/\s{2,}/g, " ") : out;
}

/** Every path with CTR copy (for the length/duplicate tests). */
export function ctrPaths(): string[] {
  return Object.keys(COPY);
}
