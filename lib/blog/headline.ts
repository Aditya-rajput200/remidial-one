// Headline guard for blog titles. Google Discover's content policy demotes
// clickbait and sensationalism: misleading or exaggerated titles, withholding
// key information to bait clicks, shouting (ALL CAPS, "!!!"), and promises a
// tutoring brand can't keep ("guaranteed marks"). Deterministic, so it runs
// live in the editor and alongside the AI QA review. Pure; unit-tested.

export type HeadlineIssue = { level: "fail" | "warn"; check: string; detail: string };

// Exam boards, exams and subjects legitimately written in capitals.
const ACRONYMS = new Set([
  "CBSE", "ICSE", "ISC", "IGCSE", "NCERT", "NIOS", "JEE", "NEET", "CUET", "NTSE", "NMMS", "UPSC", "SSC",
  "IIT", "NIT", "IIM", "KVPY", "IMO", "NSO", "IEO", "SOF", "SAT", "ACT", "GRE", "GMAT", "IELTS", "TOEFL",
  "STEM", "PCM", "PCB", "EVS", "SST", "MCQ", "MCQS", "FAQ", "FAQS", "PDF", "PYQ", "PYQS", "CGPA", "GPA",
  "AI", "IB", "UK", "USA", "UAE", "NRI", "ADHD", "IQ", "PTM", "HOTS",
]);

const FAIL_PHRASES: [RegExp, string][] = [
  [/\byou won'?t believe\b/i, "“you won't believe”"],
  [/\b(?:can'?t|cannot) believe\b/i, "“can't believe”"],
  [/\bshock(?:ing|ed)?\b/i, "“shocking”"],
  [/\bjaw[- ]dropping\b/i, "“jaw-dropping”"],
  [/\bmind[- ]?blow(?:ing|n)\b|\bblow your mind\b/i, "“mind-blowing”"],
  [/\bwhat happen(?:ed|s) next\b/i, "“what happened next”"],
  [/\b(?:one|this|1) (?:weird |simple |secret )?trick\b/i, "“one trick”"],
  [/\b(?:teachers?|schools?|doctors?|toppers?) (?:hate|don'?t want you to know)\b/i, "“teachers hate this”"],
  [/\bclick here\b|\bmust[- ]see\b|\bgone wrong\b|\binsane\b|\bunbelievable\b/i, "click-bait wording"],
  [/\bguarantee(?:d|s)?\b|\b100 ?% (?:marks|results?|success|pass)\b|\bnever fail\b/i, "the promise of guaranteed results"],
];

const WARN_PHRASES: [RegExp, string][] = [
  [
    /^(?:this|these|that) (?:one |simple |little )?\w+(?: \w+)? (?:will|can|is|are|could)\b/i,
    "It opens with “This … will …” without saying what “this” is — name it.",
  ],
  [/\b(?:here'?s|this is) (?:why|what|how)\s*[.!?…]*$/i, "It ends on “here's why”, holding back the answer — put the answer in the title."],
  [/\b(?:secret|hidden truth|nobody tells you|no one tells you)\b/i, "“Secret / nobody tells you” framing reads as bait."],
  [/\b(?:ultimate|best ever|perfect|miracle|magic(?:al)?)\b/i, "Hype words (“ultimate”, “perfect”, “magic”) — be specific instead."],
];

export const HEADLINE_MIN = 30;
export const HEADLINE_MAX = 110;

export function checkHeadline(rawTitle: string): HeadlineIssue[] {
  const title = rawTitle.trim().replace(/\s+/g, " ");
  if (!title) return [];
  const issues: HeadlineIssue[] = [];

  const shouted = (title.match(/\b[A-Z]{4,}\b/g) ?? []).filter((w) => !ACRONYMS.has(w));
  if (shouted.length > 0) {
    issues.push({ level: "fail", check: "No ALL-CAPS words", detail: `Write ${shouted.slice(0, 3).join(", ")} in normal case.` });
  }

  if (/[!?]{2,}/.test(title)) {
    issues.push({ level: "fail", check: "No stacked punctuation", detail: "Drop the repeated “!!” / “?!”." });
  } else if (title.includes("!")) {
    issues.push({ level: "warn", check: "Avoid exclamation marks", detail: "A calm, factual headline reads as more trustworthy." });
  }

  for (const [re, label] of FAIL_PHRASES) {
    if (re.test(title)) issues.push({ level: "fail", check: "No click-bait or over-promising", detail: `Remove ${label}.` });
  }
  for (const [re, detail] of WARN_PHRASES) {
    if (re.test(title)) issues.push({ level: "warn", check: "Say what the reader gets", detail });
  }

  if (title.length < HEADLINE_MIN) {
    issues.push({ level: "warn", check: "Descriptive length", detail: `Only ${title.length} characters — say who it's for and what they'll learn.` });
  } else if (title.length > HEADLINE_MAX) {
    issues.push({ level: "warn", check: "Descriptive length", detail: `${title.length} characters — Discover cards cut long titles; aim for under ${HEADLINE_MAX}.` });
  }

  return issues;
}

/** QA-checklist rows (same shape as the AI QA report's checklist) for the headline. */
export function headlineChecklist(title: string): { check: string; status: "pass" | "fail" | "warn"; detail: string }[] {
  const issues = checkHeadline(title);
  if (issues.length === 0) {
    return [{ check: "Headline (Google Discover)", status: "pass", detail: "Clear, factual, no click-bait." }];
  }
  return issues.map((i) => ({ check: `Headline (Google Discover): ${i.check}`, status: i.level, detail: i.detail }));
}
