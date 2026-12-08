// Keyword clusters for every landing page: 20+ search terms per page, all of
// which the page (or the page it links to) genuinely answers.
//
// Consumed by:
//   - buildMetadata()         -> <meta name="keywords">
//   - servicePageGraph()      -> WebPage.keywords in the JSON-LD @graph
//   - <KeywordCluster>        -> the visible "Popular searches" block, where each
//                                term links to the page that owns that intent
//
// Curated terms (each page's primaryKeyword + the depth files' `secondary`
// lists) come first; the generated variants below fill the cluster out to the
// floor. lib/seo/__tests__/keywords.test.ts asserts every landing page reaches
// MIN_KEYWORDS unique terms.
//
// Rules: only terms the page actually serves. No exam-coaching, fee, rating or
// outcome terms we can't back up (see lib/content/depth/types.ts).

import { getCommercial } from "@/lib/content/depth/commercial";
import { serviceSubjects, serviceGrades, serviceBoards, getServicePage } from "@/lib/content/onlineTuition";
import { cityPages, getCityPage } from "@/lib/content/cities";
import { getDepth, cityDepth } from "@/lib/content/depth";
import { coreDepth } from "@/lib/content/depth/core";
import { remedialDepth } from "@/lib/content/depth/remedial";
import { skills } from "@/lib/content/skills";
import { skillPages } from "@/lib/content/skillPages";

export const MIN_KEYWORDS = 20;
/** Upper bound so the visible block stays a list of searches, not a wall of text. */
const MAX_KEYWORDS = 32;

function cluster(...lists: (string | undefined)[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const k of lists.flat()) {
    if (!k) continue;
    const norm = k.toLowerCase().replace(/\s+/g, " ").trim();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
  }
  return out.slice(0, MAX_KEYWORDS);
}

// --- /online-tuition (core money page) ---------------------------------------

const CORE_KEYWORDS = [
  "online tuition",
  "online tuition classes",
  "online tuition in india",
  "online tutor",
  "online tutors in india",
  "best online tuition",
  "1 to 1 online tuition",
  "one on one online tuition",
  "online home tuition",
  "home tuition online",
  "personal online tutor",
  "private tutor online",
  "online tuition for school students",
  "online tuition for class 5 to 12",
  "online tuition near me",
  "online tutoring for kids",
  "live online classes for students",
  "personalised online tuition",
  "cbse online tuition",
  "icse online tuition",
  "online maths tuition",
  "online science tuition",
  "online english tuition",
  "online tuition for class 10",
  "online tuition for class 12",
  "online tuition fees",
  "how to choose online tuition",
  "online tuition vs home tuition",
];

// --- Subjects ----------------------------------------------------------------

type SubjectSeed = { name: string; aliases?: string[]; classes: number[] };

const SUBJECTS: Record<string, SubjectSeed> = {
  maths: { name: "maths", aliases: ["math", "mathematics"], classes: [6, 8, 9, 10, 11, 12] },
  physics: { name: "physics", classes: [9, 10, 11, 12] },
  chemistry: { name: "chemistry", classes: [9, 10, 11, 12] },
  biology: { name: "biology", classes: [9, 10, 11, 12] },
  english: { name: "english", aliases: ["english grammar"], classes: [5, 6, 8, 10, 12] },
  science: { name: "science", classes: [5, 6, 7, 8, 9, 10] },
  "computer-science": { name: "computer science", aliases: ["coding", "python"], classes: [11, 12] },
  "social-science": { name: "social science", aliases: ["sst"], classes: [6, 7, 8, 9, 10] },
};

function subjectKeywords(slug: string): string[] {
  const s = SUBJECTS[slug];
  if (!s) return [];
  const n = s.name;
  return [
    `online ${n} tuition`,
    `${n} tuition online`,
    `online ${n} tutor`,
    `${n} tutor online`,
    `online ${n} classes`,
    `${n} tuition classes`,
    `${n} home tuition`,
    `${n} home tutor`,
    `1 to 1 ${n} tuition`,
    `one on one ${n} tutoring`,
    `personal ${n} tutor`,
    `private ${n} tutor`,
    `best online ${n} tutor`,
    `${n} tuition near me`,
    `cbse ${n} tuition`,
    `icse ${n} tuition`,
    ...s.classes.map((c) => `class ${c} ${n} tuition`),
    ...(s.aliases ?? []).flatMap((a) => [`online ${a} tuition`, `${a} tutor online`]),
  ];
}

// --- Classes 5-12 ------------------------------------------------------------

function classSubjects(n: number): string[] {
  if (n <= 8) return ["maths", "science", "english", ...(n >= 6 ? ["social science"] : [])];
  if (n <= 10) return ["maths", "science", "physics", "chemistry", "biology", "english", "social science"];
  return ["maths", "physics", "chemistry", "biology", "english", "computer science"];
}

const CLASS_EXTRAS: Record<number, string[]> = {
  5: ["primary school tuition online"],
  8: ["class 8 foundation tuition"],
  9: ["class 9 foundation tuition"],
  10: ["class 10 board exam preparation", "class 10 board exam tuition"],
  11: ["class 11 science tuition"],
  12: ["class 12 board exam preparation", "class 12 board exam tuition"],
};

function gradeKeywords(n: number): string[] {
  return [
    `online tuition for class ${n}`,
    `class ${n} tuition`,
    `class ${n} online tuition`,
    `class ${n} online classes`,
    `class ${n} tuition classes`,
    `online tutor for class ${n}`,
    `class ${n} tutor`,
    `personal tutor for class ${n}`,
    `class ${n} coaching online`,
    `class ${n} home tuition`,
    `home tutor for class ${n}`,
    `private tutor for class ${n}`,
    `1 to 1 tuition for class ${n}`,
    `best online tuition for class ${n}`,
    `class ${n} tuition near me`,
    `cbse class ${n} tuition`,
    n <= 10 ? `icse class ${n} tuition` : `isc class ${n} tuition`,
    ...(CLASS_EXTRAS[n] ?? []),
    ...classSubjects(n).map((s) => `class ${n} ${s} tuition`),
  ];
}

// --- Boards ------------------------------------------------------------------

const BOARD_KEYWORDS: Record<string, string[]> = {
  cbse: [
    "cbse online tuition", "cbse tuition", "cbse tutor online", "online cbse tutor", "cbse home tuition",
    "cbse tuition classes", "cbse online classes", "best cbse online tuition", "cbse tuition near me",
    "1 to 1 cbse tuition", "ncert tuition online", "cbse maths tuition", "cbse science tuition",
    "cbse english tuition", "cbse physics tuition", "cbse chemistry tuition", "cbse biology tuition",
    "cbse class 9 tuition", "cbse class 10 tuition", "cbse class 11 tuition", "cbse class 12 tuition",
    "cbse board exam preparation", "cbse 2026-27 syllabus tuition",
  ],
  icse: [
    "icse online tuition", "icse tuition", "icse tutor online", "online icse tutor", "icse home tuition",
    "icse tuition classes", "icse online classes", "best icse online tuition", "icse tuition near me",
    "1 to 1 icse tuition", "isc tuition online", "isc tuition", "icse maths tuition", "icse physics tuition",
    "icse chemistry tuition", "icse biology tuition", "icse english tuition", "icse class 8 tuition",
    "icse class 9 tuition", "icse class 10 tuition", "isc class 11 tuition", "isc class 12 tuition",
    "icse board exam preparation", "cisce tuition online",
  ],
  igcse: [
    "igcse online tuition", "igcse tuition", "igcse tutor online", "online igcse tutor", "igcse home tuition",
    "igcse tuition classes", "igcse online classes", "best igcse online tutor", "cambridge igcse tuition",
    "igcse tuition india", "1 to 1 igcse tuition", "igcse maths tuition", "igcse extended maths tuition",
    "igcse physics tuition", "igcse chemistry tuition", "igcse biology tuition", "igcse english tuition",
    "igcse science tuition", "igcse grade 9 tuition", "igcse grade 10 tuition", "igcse past paper practice",
    "igcse exam preparation",
  ],
  ib: [
    "ib online tuition", "ib tuition", "ib tutor online", "online ib tutor", "ib home tuition", "ib tuition classes",
    "best ib online tutor", "ib tuition india", "1 to 1 ib tuition", "ib myp tuition", "ib diploma tuition",
    "ib dp tutor", "ib maths tuition", "ib maths aa tuition", "ib maths ai tuition", "ib physics tutor",
    "ib chemistry tuition", "ib biology tuition", "ib english tuition", "ib internal assessment help",
    "ib extended essay guidance", "ib exam preparation",
  ],
  "state-board": [
    "state board online tuition", "state board tuition", "state board tutor online", "state board home tuition",
    "state board tuition classes", "state board online classes", "1 to 1 state board tuition",
    "ssc tuition online", "hsc tuition online", "sslc tuition online", "maharashtra board tuition",
    "karnataka board tuition", "tamil nadu board tuition", "gseb tuition online", "wbbse tuition online",
    "state board maths tuition", "state board science tuition", "state board english tuition",
    "state board class 10 tuition", "state board class 12 tuition", "state board exam preparation",
  ],
};

// --- Cities ------------------------------------------------------------------

function cityKeywords(name: string): string[] {
  const c = name.toLowerCase();
  return [
    `online tuition in ${c}`,
    `online tuition ${c}`,
    `home tuition in ${c}`,
    `home tutor in ${c}`,
    `online tutor in ${c}`,
    `private tutor in ${c}`,
    `tuition classes in ${c}`,
    `best tuition in ${c}`,
    `1 to 1 tuition in ${c}`,
    `maths tuition in ${c}`,
    `science tuition in ${c}`,
    `physics tuition in ${c}`,
    `chemistry tuition in ${c}`,
    `english tuition in ${c}`,
    `class 10 tuition in ${c}`,
    `class 12 tuition in ${c}`,
    `cbse tuition in ${c}`,
    `icse tuition in ${c}`,
    `tuition near me ${c}`,
  ];
}

// --- Standalone landing pages ------------------------------------------------

const STATIC_KEYWORDS: Record<string, string[]> = {
  "/book-counselling": [
    "free student counselling call", "free student counseling call", "book student counselling", "book student counseling",
    "education counselling for parents", "education counseling for parents", "academic counselling for students",
    "academic counseling for students", "student learning guidance", "online tuition counselling",
    "online tuition counseling", "counselling for learning difficulties", "counseling for learning difficulties",
    "help choosing a tutor", "help choosing an online tutor", "find a mentor for my child",
    "1 to 1 tuition guidance", "personalized tuition guidance", "learning gap guidance",
    "free education guidance for parents", "talk to an education counsellor", "talk to an education counselor",
  ],
  "/": [
    "remedial one", "online tuition", "1 to 1 online tuition", "remedial classes", "personalized learning",
    "learning gap assessment", "online tutor india", "home tuition online", "private tutor online",
    "one on one tutoring", "online classes for class 5 to 12", "cbse online tuition", "icse online tuition",
    "online maths tuition", "online science tuition", "online english tuition", "mentorship for students",
    "student mentorship platform", "skills classes for students", "online learning platform india",
    "personalised tuition", "tuition for weak students",
  ],
  "/remedial-classes": [
    ...remedialDepth.keywords,
    "remedial classes for weak students", "remedial classes for slow learners", "remedial education",
    "remedial coaching", "remedial maths classes", "remedial english classes", "remedial science classes",
    "remedial classes for class 9", "remedial classes for class 10", "remedial teaching online",
    "catch up tuition", "bridge course for students", "tuition for weak students",
    "help for students falling behind", "remedial program for students", "remedial learning",
    "remedial support online", "1 to 1 remedial tuition",
  ],
  "/one-to-one-tuition": [
    "one to one tuition", "1 to 1 tuition", "1 on 1 tutoring", "one on one tutoring online", "one to one online classes",
    "1:1 online classes", "personal tutor", "personal tutor online", "private tutor online", "private tuition online",
    "individual tuition", "individual coaching for students", "dedicated tutor", "personal tuition for students",
    "one to one maths tuition", "one to one english tuition", "one on one classes for kids", "private home tutor online",
    "personal teacher online", "1 to 1 tutoring india", "one to one mentoring for students", "how 1 to 1 tuition works",
  ],
  "/personalized-learning": [
    "personalized learning", "personalised learning", "personalized learning for students", "personalized education",
    "personalised tuition", "personalized tutoring", "personalized learning plan", "personalized study plan",
    "customised learning plan", "individualised learning", "adaptive learning for students", "student centred learning",
    "tailored tuition", "personalised online classes", "learning at your own pace", "self paced learning with a mentor",
    "personalized coaching for students", "one to one personalised learning", "differentiated instruction",
    "personalized learning in india", "goal based learning plan",
  ],
  "/learning-gap-assessment": [
    "learning gap assessment", "learning gap analysis", "learning gaps in students", "how to identify learning gaps",
    "diagnostic assessment for students", "diagnostic test for students", "free diagnostic test", "student assessment online",
    "free learning assessment", "academic assessment for students", "learning level assessment", "baseline assessment for students",
    "topic wise assessment", "maths diagnostic test", "english diagnostic test", "science diagnostic test",
    "learning gap test online", "assessment for remedial teaching", "student progress tracking",
    "chapter wise test for students", "learning outcome assessment",
  ],
  "/online-tuition/all-classes-and-subjects": [
    "online tuition for all classes", "online tuition for all subjects", "tuition for class 5 to 12",
    "class wise online tuition", "subject wise online tuition", "board wise online tuition",
    "online classes for all subjects", "online tuition directory", "cbse online tuition", "icse online tuition",
    "igcse online tuition", "ib online tuition", "state board online tuition", "online maths tuition",
    "online physics tuition", "online chemistry tuition", "online biology tuition", "online english tuition",
    "online tuition for class 10", "online tuition for class 12", "online tuition by city", "home tuition online",
  ],
  "/skills": [
    "skills for students", "life skills for students", "soft skills for students", "skills beyond academics",
    "skill development classes for kids", "online skills classes for students", "public speaking classes for students",
    "personality development classes", "confidence building for students", "critical thinking for students",
    "creativity classes for kids", "leadership skills for students", "digital skills for students",
    "1 to 1 skills coaching", "extracurricular classes online", "21st century skills for students",
    "communication skills for students", "holistic development of students", "skill classes near me",
    "personal mentor for students",
  ],
  "/classes": [
    "online tuition by class", "tuition for class 5 to 12", "class wise tuition", "classes 5 to 8 tuition",
    "classes 9 and 10 tuition", "classes 11 and 12 tuition", "middle school tuition online", "secondary school tuition online",
    "senior secondary tuition online", "board exam preparation", "foundation classes for students",
    "online tuition for class 5", "online tuition for class 6", "online tuition for class 7", "online tuition for class 8",
    "online tuition for class 9", "online tuition for class 10", "online tuition for class 11", "online tuition for class 12",
    "1 to 1 tuition by class",
  ],
};

const CLASS_BAND_CLASSES: Record<string, number[]> = {
  "classes-5-8": [5, 6, 7, 8],
  "classes-9-10": [9, 10],
  "classes-11-12": [11, 12],
};

function classBandKeywords(slug: string): string[] {
  const classes = CLASS_BAND_CLASSES[slug] ?? [];
  if (!classes.length) return [];
  const range = `${classes[0]} to ${classes[classes.length - 1]}`;
  return [
    `tuition for class ${range}`,
    `online tuition for class ${range}`,
    `1 to 1 tuition for class ${range}`,
    `online classes for class ${range}`,
    ...classes.flatMap((n) => [`online tuition for class ${n}`, `class ${n} tuition`, `class ${n} online classes`, `class ${n} home tuition`]),
    ...classes.flatMap((n) => classSubjects(n).slice(0, classes.length > 2 ? 2 : 6).map((s) => `class ${n} ${s} tuition`)),
  ];
}

const SKILL_TOPIC: Record<string, string> = {
  leadership: "leadership skills",
  creativity: "creativity",
};

function skillKeywords(slug: string): string[] {
  const skill = skills.find((s) => s.slug === slug);
  const page = skillPages.find((p) => p.slug === slug);
  if (!skill) return [];
  const t = (SKILL_TOPIC[slug] ?? skill.name).toLowerCase();
  return [
    page?.primaryKeyword ?? `${t} classes`,
    `${t} classes for students`,
    `${t} classes for kids`,
    `online ${t} classes`,
    `${t} classes online`,
    `${t} course for students`,
    `${t} training for kids`,
    `${t} coach online`,
    `1 to 1 ${t} classes`,
    `${t} classes near me`,
    `${t} for teenagers`,
    `${t} for school students`,
    `${t} activities for students`,
    `how to improve ${t}`,
    `${t} tips for students`,
    `${t} classes in india`,
    `${t} mentor for students`,
    `best ${t} classes online`,
    `${t} lessons online`,
    `personal ${t} coach`,
    `${t} for class 5 to 12 students`,
  ];
}

// --- Public API --------------------------------------------------------------

/** The keyword cluster for a landing-page path (e.g. "/online-tuition/maths"). */
export function keywordsFor(path: string): string[] {
  const sheet = getCommercial(path)?.keywords ?? [];
  if (sheet.length === 0) return baseKeywordsFor(path);
  // Sheet keywords lead; then the existing cluster, still capped at MAX_KEYWORDS.
  return cluster(sheet, baseKeywordsFor(path));
}

function baseKeywordsFor(path: string): string[] {
  if (path === "/online-tuition") return cluster(CORE_KEYWORDS, coreDepth.keywords);

  const tuition = path.match(/^\/online-tuition\/([^/]+)$/);
  if (tuition) {
    const slug = tuition[1];
    const city = getCityPage(slug);
    if (city) {
      return cluster([city.primaryKeyword], cityDepth[city.slug]?.keywords.secondary ?? [], cityKeywords(city.name));
    }
    const page = getServicePage(slug);
    if (page) {
      const depth = getDepth(slug);
      const generated =
        page.kind === "subject"
          ? subjectKeywords(slug)
          : page.kind === "grade"
            ? gradeKeywords(Number(slug.replace("class-", "")))
            : page.kind === "board"
              ? BOARD_KEYWORDS[slug] ?? []
              : [];
      return cluster([page.primaryKeyword], depth?.keywords.secondary ?? [], generated);
    }
  }

  const skill = path.match(/^\/skills\/([^/]+)$/);
  if (skill) return cluster(skillKeywords(skill[1]));

  const band = path.match(/^\/classes\/([^/]+)$/);
  if (band) return cluster(classBandKeywords(band[1]));

  return cluster(STATIC_KEYWORDS[path] ?? []);
}

/** Every landing page that must carry a keyword cluster (used by the test). */
export function landingPagePaths(): string[] {
  return [
    ...Object.keys(STATIC_KEYWORDS),
    "/online-tuition",
    ...serviceSubjects.map((p) => `/online-tuition/${p.slug}`),
    ...serviceGrades.map((p) => `/online-tuition/${p.slug}`),
    ...serviceBoards.map((p) => `/online-tuition/${p.slug}`),
    ...cityPages.map((c) => `/online-tuition/${c.slug}`),
    ...skillPages.map((p) => `/skills/${p.slug}`),
    ...Object.keys(CLASS_BAND_CLASSES).map((s) => `/classes/${s}`),
  ];
}

// --- Which page owns a search term --------------------------------------------

const CITY_ALIASES: [RegExp, string][] = [
  [/\b(delhi|ncr|noida|gurugram|gurgaon)\b/, "delhi"],
  [/\bmumbai\b/, "mumbai"],
  [/\b(bengaluru|bangalore)\b/, "bengaluru"],
  [/\bhyderabad\b/, "hyderabad"],
  [/\bchennai\b/, "chennai"],
  [/\bkolkata\b/, "kolkata"],
  [/\bpune\b/, "pune"],
  [/\bahmedabad\b/, "ahmedabad"],
];

const BOARD_ALIASES: [RegExp, string][] = [
  [/\b(igcse|cambridge)\b/, "igcse"],
  [/\b(icse|isc|cisce)\b/, "icse"],
  [/\bcbse|ncert\b/, "cbse"],
  [/\bib\b/, "ib"],
  [/\b(state board|ssc|hsc|sslc|gseb|wbbse|madhyamik|samacheer|puc|maharashtra board|karnataka board|tamil nadu board)\b/, "state-board"],
];

const SUBJECT_ALIASES: [RegExp, string][] = [
  [/\b(maths?|mathematics|ganita)\b/, "maths"],
  [/\bphysics\b/, "physics"],
  [/\bchemistry\b/, "chemistry"],
  [/\bbiology\b/, "biology"],
  [/\benglish\b/, "english"],
  [/\b(computer science|coding|python)\b/, "computer-science"],
  [/\b(social science|sst)\b/, "social-science"],
  [/\bscience\b/, "science"],
];

/**
 * The landing page that best answers a search term, or undefined when none
 * does. Most specific intent wins: city > class > board > subject > service.
 */
export function keywordHref(keyword: string): string | undefined {
  const k = keyword.toLowerCase();
  if (k === "remedial one") return "/";

  const skill = skills.find((s) => k.includes(s.name.toLowerCase()));
  if (skill) return `/skills/${skill.slug}`;
  if (/\bskills?\b/.test(k) && !/\b(tuition|tutor)\b/.test(k)) return "/skills";

  for (const [re, slug] of CITY_ALIASES) if (re.test(k)) return `/online-tuition/${slug}`;

  const classN = k.match(/\bclass (\d{1,2})\b(?! to)/);
  if (classN && Number(classN[1]) >= 3 && Number(classN[1]) <= 12) return `/online-tuition/class-${classN[1]}`;

  for (const [re, slug] of BOARD_ALIASES) if (re.test(k)) return `/online-tuition/${slug}`;
  for (const [re, slug] of SUBJECT_ALIASES) if (re.test(k)) return `/online-tuition/${slug}`;

  if (/remedial|catch up|slow learner|weak student|falling behind|bridge course/.test(k)) return "/remedial-classes";
  if (/learning gap|diagnostic|assessment|baseline/.test(k)) return "/learning-gap-assessment";
  if (/personali[sz]ed|customi[sz]ed|individuali[sz]ed|adaptive|tailored|own pace|self paced/.test(k)) return "/personalized-learning";
  if (/\b(one to one|1 to 1|1 on 1|one on one|1:1)\b|personal tutor|private tutor|individual tuition/.test(k)) return "/one-to-one-tuition";
  if (/\b(tuition|tutor|tutoring)\b/.test(k)) return "/online-tuition";
  return undefined;
}
