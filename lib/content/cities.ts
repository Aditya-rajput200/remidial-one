// Phase 4 of the SEO strategy — local "city" landing pages that capture
// location-qualified online-tuition searches (e.g. "online tuition in Delhi").
// These live at the same /online-tuition/{slug} route as the subject/grade/board
// pages (see lib/content/onlineTuition.ts) but use a richer, locality-aware
// template (app/(marketing)/online-tuition/[slug]/CityTuitionPage.tsx) because
// local-intent searchers care about commute, board coverage in their area, and
// online-vs-home tuition tradeoffs specific to their city. Scaling to more
// cities is just adding another CitySeed below — no new route needed.
//
// Costs are never typed as numbers here. The hourly fees live in /admin/plans
// and reach these pages through `{fee:N}` placeholders (lib/plans/publicPricing.ts
// fillPricing) and the live fee table, so they can't drift.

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
  /** Neighbourhoods grouped by zone, for the "areas we teach" block. Online only: no centres or home visits. */
  areas: CityArea[];
  /** Home tutor vs online 1-to-1, row by row (rendered as a comparison table). */
  comparison: { label: string; home: string; online: string }[];
  /** What tuition covers at each stage, with links to the class pages. */
  classBands: { title: string; classes: string; detail: string; links: { label: string; href: string }[] }[];
  faqs: { question: string; answer: string }[];
};

export type CityArea = { zone: string; places: string[] };

type CitySeed = {
  slug: string;
  name: string;
  localities: string[];
  /** Wider list of real neighbourhoods by zone (names only, no claims about them). */
  areas: CityArea[];
  /** One sentence characterising why online tuition fits this city specifically. */
  context: string;
};

const CITY_SEEDS: CitySeed[] = [
  {
    slug: "delhi",
    name: "Delhi",
    localities: ["South Delhi", "Dwarka", "Rohini", "Noida", "Gurgaon/Gurugram", "Greater Noida", "East Delhi"],
    areas: [
      { zone: "South Delhi", places: ["Saket", "Vasant Kunj", "Greater Kailash", "Lajpat Nagar", "Hauz Khas", "Malviya Nagar", "Kalkaji"] },
      { zone: "West Delhi", places: ["Dwarka", "Janakpuri", "Vikaspuri", "Uttam Nagar", "Najafgarh", "Rajouri Garden", "Punjabi Bagh", "Palam"] },
      { zone: "North Delhi", places: ["Rohini", "Pitampura", "Shalimar Bagh", "Model Town", "Mukherjee Nagar", "Ashok Vihar"] },
      { zone: "East Delhi", places: ["Mayur Vihar", "Laxmi Nagar", "Preet Vihar", "Patparganj", "Shahdara", "Vasundhara Enclave"] },
      { zone: "Central Delhi", places: ["Karol Bagh", "Rajinder Nagar", "Patel Nagar", "Paharganj"] },
      { zone: "Delhi NCR", places: ["Noida", "Greater Noida", "Gurugram", "Ghaziabad", "Faridabad"] },
    ],
    context: "Families across the NCR — from South Delhi to Noida and Gurugram — juggle school, activities and long tuition-centre commutes.",
  },
  {
    slug: "mumbai",
    name: "Mumbai",
    localities: ["Andheri", "Bandra", "Powai", "Thane", "Navi Mumbai", "Borivali", "Malad"],
    areas: [
      { zone: "Western suburbs", places: ["Andheri", "Bandra", "Juhu", "Goregaon", "Malad", "Kandivali", "Borivali", "Santacruz"] },
      { zone: "Central and harbour suburbs", places: ["Powai", "Ghatkopar", "Vikhroli", "Mulund", "Chembur", "Kurla"] },
      { zone: "South and central Mumbai", places: ["Colaba", "Malabar Hill", "Worli", "Dadar", "Parel", "Matunga"] },
      { zone: "Mumbai Metropolitan Region", places: ["Thane", "Navi Mumbai", "Kalyan", "Dombivli", "Mira Road", "Vasai-Virar"] },
    ],
    context: "With commute times among the longest of any Indian city, a mentor who comes to you online saves real hours every week.",
  },
  {
    slug: "bengaluru",
    name: "Bengaluru",
    localities: ["Whitefield", "Koramangala", "HSR Layout", "Electronic City", "Indiranagar", "Jayanagar"],
    areas: [
      { zone: "East Bengaluru", places: ["Whitefield", "Indiranagar", "Marathahalli", "KR Puram", "Bellandur", "Sarjapur Road"] },
      { zone: "South Bengaluru", places: ["Koramangala", "HSR Layout", "Jayanagar", "JP Nagar", "BTM Layout", "Bannerghatta Road", "Electronic City"] },
      { zone: "North Bengaluru", places: ["Hebbal", "Yelahanka", "RT Nagar", "Thanisandra", "Hennur"] },
      { zone: "West Bengaluru", places: ["Rajajinagar", "Malleshwaram", "Vijayanagar", "Basaveshwaranagar", "Kengeri"] },
    ],
    context: "In a city built around IT-hour schedules and long cross-town commutes, sessions that need no travel fit real family routines.",
  },
  {
    slug: "hyderabad",
    name: "Hyderabad",
    localities: ["Gachibowli", "Banjara Hills", "Kukatpally", "Secunderabad", "Madhapur", "Hitech City"],
    areas: [
      { zone: "IT corridor", places: ["Gachibowli", "Madhapur", "Hitech City", "Kondapur", "Nanakramguda", "Manikonda"] },
      { zone: "Central Hyderabad", places: ["Banjara Hills", "Jubilee Hills", "Ameerpet", "Begumpet", "Somajiguda", "Himayatnagar"] },
      { zone: "North-west", places: ["Kukatpally", "Miyapur", "Bachupally", "Nizampet"] },
      { zone: "Secunderabad and east", places: ["Secunderabad", "Alwal", "Kompally", "Uppal", "LB Nagar", "Dilsukhnagar"] },
    ],
    context: "As Hyderabad's tech and pharma families juggle demanding work hours, online sessions fit around the household's actual schedule.",
  },
  {
    slug: "chennai",
    name: "Chennai",
    localities: ["Adyar", "Anna Nagar", "T Nagar", "Velachery", "OMR", "Porur"],
    areas: [
      { zone: "South Chennai", places: ["Adyar", "Besant Nagar", "Mylapore", "Velachery", "Tambaram", "Chromepet"] },
      { zone: "OMR and ECR", places: ["Sholinganallur", "Thoraipakkam", "Perungudi", "Navalur", "Siruseri", "Neelankarai"] },
      { zone: "Central and west", places: ["Anna Nagar", "T Nagar", "Kodambakkam", "Vadapalani", "Ashok Nagar", "Porur"] },
      { zone: "North Chennai", places: ["Perambur", "Kolathur", "Ambattur", "Madhavaram"] },
    ],
    context: "From OMR to Anna Nagar, Chennai families can choose a mentor by fit and board — not by who happens to live nearby.",
  },
  {
    slug: "kolkata",
    name: "Kolkata",
    localities: ["Salt Lake", "New Town", "Behala", "Howrah", "Park Street area", "Rajarhat"],
    areas: [
      { zone: "Salt Lake and New Town", places: ["Salt Lake", "New Town", "Rajarhat", "Baguiati", "Kestopur"] },
      { zone: "South Kolkata", places: ["Behala", "Tollygunge", "Jadavpur", "Garia", "Ballygunge", "Alipore"] },
      { zone: "Central and north Kolkata", places: ["Park Street area", "Shyambazar", "Dum Dum", "Baranagar", "Ultadanga"] },
      { zone: "Across the Hooghly", places: ["Howrah", "Bally", "Serampore"] },
    ],
    context: "Across South Kolkata, Salt Lake and New Town, a good mentor is no longer limited by which neighbourhood they live in.",
  },
  {
    slug: "pune",
    name: "Pune",
    localities: ["Kothrud", "Hinjewadi", "Viman Nagar", "Baner", "Wakad", "Aundh"],
    areas: [
      { zone: "West Pune", places: ["Kothrud", "Baner", "Aundh", "Pashan", "Bavdhan", "Warje"] },
      { zone: "Hinjewadi and Pimpri-Chinchwad", places: ["Hinjewadi", "Wakad", "Pimple Saudagar", "Pimpri", "Chinchwad", "Nigdi"] },
      { zone: "East Pune", places: ["Viman Nagar", "Kharadi", "Kalyani Nagar", "Wagholi", "Hadapsar", "Magarpatta"] },
      { zone: "Central Pune", places: ["Shivajinagar", "Deccan", "Camp", "Sadashiv Peth"] },
    ],
    context: "With IT and education hubs spread across Hinjewadi, Baner and Kothrud, online tuition removes the cross-city commute entirely.",
  },
  {
    slug: "ahmedabad",
    name: "Ahmedabad",
    localities: ["Satellite", "Vastrapur", "Bopal", "Navrangpura", "SG Highway", "Maninagar"],
    areas: [
      { zone: "West Ahmedabad", places: ["Satellite", "Vastrapur", "Bodakdev", "Prahlad Nagar", "Thaltej", "Navrangpura", "Paldi"] },
      { zone: "SG Highway and beyond", places: ["SG Highway", "Bopal", "South Bopal", "Shela", "Gota", "Chandkheda"] },
      { zone: "East Ahmedabad", places: ["Maninagar", "Naroda", "Nikol", "Bapunagar", "Vastral"] },
      { zone: "Gandhinagar", places: ["Gandhinagar", "Kudasan", "Sargasan"] },
    ],
    context: "From Satellite to Vastrapur and the SG Highway corridor, Ahmedabad families get the same mentor quality without needing a home visit.",
  },
];

function buildCityPage(seed: CitySeed): CityPage {
  const { name, localities, areas, context } = seed;
  const localityList = localities.join(", ");
  const zoneList = areas.map((a) => a.zone).join(", ");

  return {
    slug: seed.slug,
    kind: "city",
    name,
    navLabel: name,
    h1: `Online Tuition Classes in ${name}`,
    title: `Online Tuition Classes in ${name} | 1-to-1 Tutors`,
    metaDescription: `Online tuition classes in ${name} for Classes 3–12: a personal 1-to-1 tutor for CBSE, ICSE, IGCSE, IB and State boards, published hourly fees and a free learning-gap assessment.`,
    primaryKeyword: `online tuition in ${name}`,
    intro: `${context} Sessions are 1-to-1 and live, and every plan starts from a learning-gap assessment matched to the student's own board.`,
    usp: `Online tuition for ${name} students on CBSE, ICSE, IGCSE, IB and the state board, with one mentor per student.`,
    localities,
    areas,
    comparison: [
      { label: "Choice of tutor", home: `Only tutors who can travel to your part of ${name}`, online: "Matched by subject, board and the student's gaps, from a wider pool of mentors" },
      { label: "Travel and timing", home: `Sessions depend on the tutor's commute and ${name} traffic`, online: "No travel; the same weekly slot is kept from home" },
      { label: "Board fit", home: "Depends on which nearby tutor is available", online: "Mentor chosen for CBSE, ICSE, IGCSE, IB or the state board" },
      { label: "Teaching tools", home: "Notebook and textbook at the table", online: "Live video, a shared whiteboard and notes shared after class" },
      { label: "Progress tracking", home: "Usually verbal updates", online: "Chapter-level progress the parent can see on their dashboard" },
      { label: "Cost", home: "Hourly fee, often with a travel charge", online: "Published hourly fee, no travel charge" },
      { label: "Best for", home: "Students who need a person physically present to stay focused", online: "Students who can sit at a laptop or tablet for a focused hour" },
    ],
    classBands: [
      { title: "Primary foundation", classes: "Classes 3–5", detail: "Reading, writing, number sense and arithmetic, English and EVS, so basics are secure before middle school.", links: [{ label: "Class 5", href: "/online-tuition/class-5" }] },
      { title: "Middle school", classes: "Classes 6–8", detail: "Maths, science, English and social science, closing concept gaps before the jump in difficulty in Class 9.", links: [{ label: "Class 6", href: "/online-tuition/class-6" }, { label: "Class 7", href: "/online-tuition/class-7" }, { label: "Class 8", href: "/online-tuition/class-8" }] },
      { title: "Board years", classes: "Classes 9–10", detail: "The full board syllabus with chapter tests, past papers and answer-writing practice for the Class 10 board exam.", links: [{ label: "Class 9", href: "/online-tuition/class-9" }, { label: "Class 10", href: "/online-tuition/class-10" }] },
      { title: "Senior secondary", classes: "Classes 11–12", detail: "Physics, Chemistry, Maths, Biology, Computer Science and English for the Class 12 board, with concept practice that also supports entrance-exam preparation.", links: [{ label: "Class 11", href: "/online-tuition/class-11" }, { label: "Class 12", href: "/online-tuition/class-12" }] },
    ],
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
    costInfo: `Online tuition fees in ${name} vary by class, board, subject and how many sessions a week a student takes — there's no single number that applies to everyone. A Class 5 student taking one weekly session costs differently from a Class 12 student preparing for boards across three subjects. Remedial One publishes a per-hour fee for each class, so the monthly cost is simply the hourly fee times the hours booked; a free counselling call helps decide how many hours are worth booking.`,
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
        answer: `Yes — Classes 3 to 12, across CBSE, ICSE, IGCSE, IB and State boards, with a mentor matched to your child's exact syllabus.`,
      },
      {
        question: `Is online tuition better than home tuition in ${name}?`,
        answer: `It depends on what a family values. Online tuition removes commute time and widens the pool of mentors available to you in ${name}; some families still prefer a tutor physically at home. The comparison above covers the practical tradeoffs.`,
      },
      {
        question: `How much does online tuition cost in ${name}?`,
        answer: `Fees are per hour and depend on the class: Classes 3–5 {fee:4}; Classes 6–8 {fee:7}; Classes 9–10 {fee:9}; Classes 11–12 {fee:11}. There's no travel charge, and the counselling call and assessment are free.`,
      },
      {
        question: `Do you cover areas like ${localities[0]} and ${localities[1]} in ${name}?`,
        answer: `Yes. Classes are live online, so they work the same anywhere a student has a stable connection: ${localityList}, and every other part of ${name} (${zoneList}).`,
      },
      {
        question: `Do you offer home tuition in ${name}, with a tutor visiting the house?`,
        answer: `No. Remedial One teaches one-to-one online only, so there are no home visits and no tuition centre in ${name}. The session is still one student and one mentor, live, with a shared whiteboard, and many families use it in place of a home tutor because there's no travel and a wider choice of mentors.`,
      },
      {
        question: `How are tutors chosen for students in ${name}?`,
        answer: "Every mentor clears an application and subject check, an interview, a scored demo lesson and a technology check, and is then verified by the academic team before being matched with any student. Parents see the mentor teach in a demo class before choosing a plan, and can ask for a different mentor at any time.",
      },
      {
        question: "What timings are available for online classes?",
        answer: "The weekly slot is agreed with the family during the counselling call, around school hours. The student then keeps the same mentor and the same slot each week. If the school timetable changes, a new slot can be agreed.",
      },
      {
        question: "What does my child need for online tuition?",
        answer: "A laptop or tablet with a camera and microphone, a stable internet connection and a quiet place to sit. Headphones help. Sessions run in the browser with a shared whiteboard, so no special software is needed.",
      },
    ],
  };
}

export const cityPages: CityPage[] = CITY_SEEDS.map(buildCityPage);

export function getCityPage(slug: string): CityPage | undefined {
  return cityPages.find((c) => c.slug === slug);
}
