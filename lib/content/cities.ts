// Phase 4 of the SEO strategy — local "city" landing pages that capture
// location-qualified online-tuition searches (e.g. "online tuition in Delhi").
// These live at the same /online-tuition/{slug} route as the subject/grade/board
// pages (see lib/content/onlineTuition.ts) but use a richer, locality-aware
// template (app/(marketing)/online-tuition/[slug]/CityTuitionPage.tsx) because
// local-intent searchers care about commute, board coverage in their area, and
// online-vs-home tuition tradeoffs specific to their city. Scaling to more
// cities is just adding another CitySeed below — no new route needed.
//
// Costs are deliberately never stated as numbers: per public/llms.txt, Remedial
// One does not publish pricing, so the "how much does it cost" section stays
// qualitative and points to a free counselling call for an exact quote.

export type CityPage = {
  slug: string; // path is /online-tuition/{slug}
  kind: "city";
  name: string;
  h1: string;
  navLabel: string;
  title: string;
  metaDescription: string;
  primaryKeyword: string;
  intro: string;
  usp: string;
  localities: string[];
  whyChoose: string[];
  homePoints: string[];
  onlinePoints: string[];
  costInfo: string;
  howToChoose: string[];
  faqs: { question: string; answer: string }[];
};

type CitySeed = {
  slug: string;
  name: string;
  localities: string[];
  /** One sentence characterising why online tuition fits this city specifically. */
  context: string;
};

const CITY_SEEDS: CitySeed[] = [
  {
    slug: "delhi",
    name: "Delhi",
    localities: ["South Delhi", "Dwarka", "Rohini", "Noida", "Gurgaon/Gurugram", "Greater Noida", "East Delhi"],
    context: "Families across the NCR — from South Delhi to Noida and Gurugram — juggle school, activities and long tuition-centre commutes.",
  },
  {
    slug: "mumbai",
    name: "Mumbai",
    localities: ["Andheri", "Bandra", "Powai", "Thane", "Navi Mumbai", "Borivali", "Malad"],
    context: "With commute times among the longest of any Indian city, a mentor who comes to you online saves real hours every week.",
  },
  {
    slug: "bengaluru",
    name: "Bengaluru",
    localities: ["Whitefield", "Koramangala", "HSR Layout", "Electronic City", "Indiranagar", "Jayanagar"],
    context: "In a city built around IT-hour schedules and long cross-town commutes, sessions that need no travel fit real family routines.",
  },
  {
    slug: "hyderabad",
    name: "Hyderabad",
    localities: ["Gachibowli", "Banjara Hills", "Kukatpally", "Secunderabad", "Madhapur", "Hitech City"],
    context: "As Hyderabad's tech and pharma families juggle demanding work hours, online sessions fit around the household's actual schedule.",
  },
  {
    slug: "chennai",
    name: "Chennai",
    localities: ["Adyar", "Anna Nagar", "T Nagar", "Velachery", "OMR", "Porur"],
    context: "From OMR to Anna Nagar, Chennai families can choose a mentor by fit and board — not by who happens to live nearby.",
  },
  {
    slug: "kolkata",
    name: "Kolkata",
    localities: ["Salt Lake", "New Town", "Behala", "Howrah", "Park Street area", "Rajarhat"],
    context: "Across South Kolkata, Salt Lake and New Town, a good mentor is no longer limited by which neighbourhood they live in.",
  },
  {
    slug: "pune",
    name: "Pune",
    localities: ["Kothrud", "Hinjewadi", "Viman Nagar", "Baner", "Wakad", "Aundh"],
    context: "With IT and education hubs spread across Hinjewadi, Baner and Kothrud, online tuition removes the cross-city commute entirely.",
  },
  {
    slug: "ahmedabad",
    name: "Ahmedabad",
    localities: ["Satellite", "Vastrapur", "Bopal", "Navrangpura", "SG Highway", "Maninagar"],
    context: "From Satellite to Vastrapur and the SG Highway corridor, Ahmedabad families get the same mentor quality without needing a home visit.",
  },
];

function buildCityPage(seed: CitySeed): CityPage {
  const { name, localities, context } = seed;
  const localityList = localities.join(", ");

  return {
    slug: seed.slug,
    kind: "city",
    name,
    navLabel: name,
    h1: `Online Tuition Classes in ${name}`,
    title: `Online Tuition in ${name} — 1-to-1 Classes`,
    metaDescription: `Online tuition in ${name} with a personal 1-to-1 mentor for Classes 5–12. Assessment-led sessions matched to CBSE, ICSE, IGCSE, IB and State boards. Book a free assessment.`,
    primaryKeyword: `online tuition in ${name}`,
    intro: `Online tuition in ${name} means one mentor teaching one student, live — no batches, no shared pace. ${context} A learning-gap assessment comes first, so every ${name} student's sessions are built around the topics they actually need, whether that's board-exam preparation or catching up on a specific chapter.`,
    usp: `1-to-1 online tuition for ${name} families — assessment-led, matched to your board and class, on a schedule that works around you.`,
    localities,
    whyChoose: [
      context,
      "A mentor matched to your child's exact board — CBSE, ICSE, IGCSE, IB or State — and class",
      "A learning-gap assessment before the first session, so time isn't spent re-teaching what's already known",
      "No batch, no shared pace — every session belongs to the student alone",
    ],
    homePoints: [
      `Limited to tutors who can physically reach you in ${name}`,
      `Session quality can be affected by ${name} traffic, weather and commute time`,
      "A smaller pool of mentors to choose from, since reach is limited by geography",
      "Often includes a travel or conveyance charge",
    ],
    onlinePoints: [
      "Matched with the right mentor for your board and class, from a much wider pool",
      `Same mentor, same time, every week — unaffected by traffic in ${name}`,
      "Choice driven by fit and expertise, not just who lives nearby",
      "No travel charge built into the session",
    ],
    costInfo: `Online tuition fees in ${name} vary by class, board, subject and how many sessions a week a student takes — there's no single number that applies to everyone. A Class 5 student taking one weekly session costs differently from a Class 12 student preparing for boards across three subjects. Remedial One doesn't publish blanket pricing for that reason; the accurate way to know your cost is a free counselling call, where we go over your child's class, board and subjects and give you an exact, no-obligation quote.`,
    howToChoose: [
      "Ask whether teaching is genuinely 1-to-1, or a small batch marketed as personal attention",
      "Check if sessions start with a real assessment of what the student already knows",
      "Confirm mentor experience with your specific board — CBSE, ICSE, IGCSE, IB or State — not just the subject in general",
      "Look for chapter- and topic-level progress tracking, not just attendance updates",
      `Make sure scheduling works around your family's routine in ${name}, not a fixed batch timetable`,
    ],
    faqs: [
      {
        question: `Is online tuition available in ${name} for all classes and boards?`,
        answer: `Yes — Classes 5 to 12, across CBSE, ICSE, IGCSE, IB and State boards, with a mentor matched to your child's exact syllabus.`,
      },
      {
        question: `Is online tuition better than home tuition in ${name}?`,
        answer: `It depends on what a family values. Online tuition removes commute time and widens the pool of mentors available to you in ${name}; some families still prefer a tutor physically at home. The comparison above covers the practical tradeoffs.`,
      },
      {
        question: `How much does online tuition cost in ${name}?`,
        answer: `It depends on the class, board, subject and number of weekly sessions — there's no fixed number. Book a free counselling call and we'll give you an exact quote for your child's needs.`,
      },
      {
        question: `Do you cover areas like ${localities[0]} and ${localities[1]} in ${name}?`,
        answer: `Yes — online tuition works the same wherever a student is connected, including ${localityList}, and anywhere else in or around ${name}.`,
      },
    ],
  };
}

export const cityPages: CityPage[] = CITY_SEEDS.map(buildCityPage);

export function getCityPage(slug: string): CityPage | undefined {
  return cityPages.find((c) => c.slug === slug);
}
