// Buying-intent layer for the commercial pages, built from
// "RemedialOne_Commercial_SEO_Keyword_Research_Updated_Dec2026.xlsx"
// (Keyword Master → Recommended target URL). One URL owns each intent cluster,
// so every keyword below appears on exactly one page.
//
// Rules (same as the rest of lib/content/depth):
// - No outcome promises, ratings, student counts or competitor claims. "Best"
//   queries are answered with selection criteria, not a claim that we are best.
// - Prices are never typed here. `{fee:N}` (Class N) and `{demo}` placeholders
//   are filled at render time from /admin/plans and the demo pricing setting
//   (lib/plans/publicPricing.ts → fillPricing), so text and schema stay true.
// - Language about students who are behind stays non-labelling.

import type { Faq, GapItem, RelatedLink, Step } from "@/lib/content/depth/types";

export type CommercialSection = {
  eyebrow: string;
  heading: string;
  paragraphs?: string[];
  points?: GapItem[];
  links?: RelatedLink[];
};

export type CommercialContent = {
  /** Exact keywords from the sheet that this URL owns (meta keywords + visible chips). */
  keywords: string[];
  title?: string;
  metaDescription?: string;
  h1?: string;
  fees: { from: number; to: number; heading: string; intro: string } | null;
  sections: CommercialSection[];
  /** Show "How we choose mentors" (E-E-A-T: real onboarding pipeline). */
  vetting?: boolean;
  /** Show the enquiry → demo → plan steps. */
  enrol?: boolean;
  faqs: Faq[];
};

// --- Shared blocks -------------------------------------------------------------

export const ENROL_STEPS: Step[] = [
  { title: "Tell us what's needed", description: "Class, subject and board — through the form on this page or WhatsApp. A counsellor replies, usually the same day." },
  { title: "Free counselling call", description: "A parent talks through concerns, school, exam dates and timing. Fees and plans are explained upfront." },
  { title: "Free learning-gap assessment", description: "A topic-level check shows which chapters, and which earlier concepts underneath them, need work." },
  { title: "Demo class with a matched mentor", description: "See how the mentor explains before committing. The current demo fee is shown in the fees section." },
  { title: "Choose a plan and schedule", description: "Plan A or Plan A+, and how many hours a week. Timings are set around school and the student." },
  { title: "Sessions start", description: "Live one-to-one classes on a shared whiteboard, with progress tracked by topic and notes shared after class." },
];

export const MENTOR_VETTING: CommercialSection = {
  eyebrow: "Who teaches",
  heading: "How Remedial One chooses its mentors",
  paragraphs: [
    "A personal tutor matters more than any platform feature, so no mentor is matched with a student until they have cleared every stage of onboarding. Parents see the mentor teach in a demo class before choosing a plan, and can ask for a different mentor at any time.",
  ],
  points: [
    { title: "Application and subject check", detail: "Subjects, classes and boards the mentor can teach are reviewed against their own education and teaching record." },
    { title: "Counselling interview", detail: "A conversation about how they explain, how they handle a student who is stuck, and how they talk to parents." },
    { title: "A scored demo lesson", detail: "Each candidate teaches a live demo in our classroom, and the reviewer scores clarity, accuracy, pacing and student engagement." },
    { title: "Technology check", detail: "Camera, audio, connection and the shared whiteboard are tested, so sessions don't lose time to set-up problems." },
    { title: "Final verification", detail: "The academic team verifies the profile before the mentor can be matched with any student." },
    { title: "Continuity after matching", detail: "A student stays with the same mentor for a subject, so the mentor builds a picture of how that student learns." },
  ],
};

// --- Helpers ------------------------------------------------------------------

const choose = (points: GapItem[], heading: string, intro: string): CommercialSection => ({
  eyebrow: "Choosing well",
  heading,
  paragraphs: [intro],
  points,
});

const feeFaq = (classN: number, label: string): Faq => ({
  question: `What are the fees for ${label} online tuition?`,
  answer: `Remedial One charges per hour of one-to-one teaching. For Class ${classN} the fee is {fee:${classN}}. A month's cost is the hourly fee multiplied by the hours you book — for example, two one-hour sessions a week is about 8 hours a month. The learning-gap assessment and counselling call are free.`,
});

const demoFaq = (label: string): Faq => ({
  question: `Is there a demo class for ${label} online tuition?`,
  answer: `Yes. {demo} The learning-gap assessment and the parent counselling call are always free, and nothing is charged for tuition until you choose a plan.`,
});

// --- Page content ---------------------------------------------------------------

const CORE: CommercialContent = {
  keywords: [
    "online tuition for school students",
    "best online tuition classes in India",
    "personalised online tuition for students",
    "best tutor for my child",
    "online tuition for all subjects",
    "affordable online tuition classes",
    "low cost one to one online tuition",
    "book online tuition demo class",
    "online tutor trial class",
    "book personal tutor for my child",
    "online tuition consultation for parents",
    "online academic support for school students",
  ],
  fees: {
    from: 3,
    to: 12,
    heading: "Online tuition fees for Classes 3–12",
    intro:
      "Fees are per hour of one-to-one teaching and depend on the class. You only pay for the hours you book; there are no registration or platform charges on top.",
  },
  sections: [
    choose(
      [
        { title: "Does it teach one student at a time?", detail: "Many 'online classes' are recorded videos or batches of 20 or more. Ask whether every live session is one student with one tutor." },
        { title: "Does it start by finding the gaps?", detail: "A good tutor checks what the student already knows before teaching. Remedial One starts with a free topic-level learning-gap assessment." },
        { title: "Is the tutor matched to class, subject and board?", detail: "CBSE, ICSE, IGCSE, IB and State boards ask different kinds of questions. The tutor should know the student's own syllabus." },
        { title: "Is the fee clear before you start?", detail: "You should know the hourly or monthly cost upfront. Our fees are published on this page and confirmed in the counselling call." },
        { title: "Can you see a class before paying for a plan?", detail: "A demo class shows how the tutor explains and whether your child is comfortable. Book one before choosing a plan." },
        { title: "Will you, the parent, see progress?", detail: "Progress should be visible by topic, not just as a test score at the end of term. Plan A+ adds weekly analysis and monthly parent reviews." },
      ],
      "How to find the best online tuition for your child",
      "There is no single best online tuition for every child — the right choice depends on the class, the subject, and what is actually holding the student back. These six questions help parents compare any online tutor or platform, including ours.",
    ),
    {
      eyebrow: "Affordable 1-to-1",
      heading: "Is one-to-one online tuition affordable?",
      paragraphs: [
        "One-to-one tuition costs more per hour than a large batch, because the whole hour belongs to one student. What keeps it affordable is that time is not spent re-teaching what the student already knows: the assessment points sessions at the topics that need work, so many families book fewer hours than they expect.",
        "Online sessions also remove the travel cost and the travel time of home tuition, and you can choose two or three hours a week rather than a fixed monthly package. The fee table below shows the exact hourly rate for each class and what a typical month costs.",
      ],
    },
    {
      eyebrow: "For parents",
      heading: "Book a personal tutor for your child, or talk to a counsellor first",
      paragraphs: [
        "If you already know what your child needs, you can book a demo class directly and choose a plan afterwards. If you're not sure — which subject to start with, whether your child needs tuition at all, or how many hours make sense — book the free parent consultation. A counsellor listens, explains the options honestly, and suggests the learning-gap assessment if it would help.",
      ],
    },
  ],
  vetting: true,
  enrol: false,
  faqs: [
    {
      question: "How much does online tuition cost per hour?",
      answer: "Fees depend on the class. Currently: Classes 3–5 {fee:4}; Classes 6–8 {fee:7}; Classes 9–10 {fee:9}; Classes 11–12 {fee:11}. You pay only for the hours you book.",
    },
    {
      question: "Can I book an online tuition demo class or trial class?",
      answer: "Yes. {demo} Book it from the Enrol page or ask the counsellor on WhatsApp to set it up.",
    },
    {
      question: "Do you offer online tuition for all subjects?",
      answer: "Remedial One covers the core school subjects — Maths, Science, Physics, Chemistry, Biology, English, Computer Science and Social Science — for Classes 3–12. Each subject has its own matched mentor.",
    },
    {
      question: "How do I find the best tutor for my child?",
      answer: "Compare tutors on four things: do they teach one-to-one, do they check what your child knows before teaching, do they know your child's board, and can you see a demo first. A free counselling call is a good place to ask these questions.",
    },
    {
      question: "Is there a consultation for parents before enrolling?",
      answer: "Yes — the parent counselling call is free and has no obligation. You can book it online or start a conversation on WhatsApp.",
    },
  ],
};

const ONE_TO_ONE: CommercialContent = {
  keywords: [
    "one to one online tuition",
    "one-on-one online tuition for students",
    "private online tutor for school students",
    "individual online tuition classes",
    "individual attention online classes",
    "online home tutor one to one",
    "one to one tutor online India",
    "personal attention tuition for children",
    "book one to one online tuition",
    "personalised tuition demo for students",
  ],
  fees: {
    from: 3,
    to: 12,
    heading: "One-to-one online tuition fees",
    intro: "Every hour is a private session with one mentor. The hourly fee depends on the student's class.",
  },
  sections: [
    {
      eyebrow: "What it means",
      heading: "What one-to-one online tuition actually means here",
      paragraphs: [
        "Individual online tuition at Remedial One is a live video session with exactly two people in it: the student and their mentor. There is no batch, no recorded lecture standing in for a teacher, and no other student's questions taking the time. It works like a private home tutor, except the tutor is chosen for the subject and board rather than for living nearby.",
        "Because the session belongs to one child, the mentor can slow down, go back to an earlier concept, change the example, or skip ahead when something is already understood. That individual attention is the whole point — and it's why the first step is always finding out what the student already knows.",
      ],
      points: [
        { title: "Private, live sessions", detail: "One student, one mentor, on video with a shared digital whiteboard both can write on." },
        { title: "A personal plan", detail: "Built from the learning-gap assessment, so sessions start at the student's real level." },
        { title: "The same mentor each time", detail: "Continuity means the mentor remembers what worked last week and what didn't." },
        { title: "Notes after class", detail: "Mentors can share the session's notes as a PDF, so revision doesn't depend on memory." },
        { title: "Flexible timing", detail: "Sessions are booked around school, coaching and family time, including weekends." },
        { title: "Across India and abroad", detail: "Any student with a laptop or tablet and a stable connection can join, wherever they live." },
      ],
    },
    {
      eyebrow: "Is it right for us?",
      heading: "When personal attention tuition makes the biggest difference",
      paragraphs: [
        "One-to-one tuition helps most when a student is quiet in class and doesn't ask questions, has fallen behind after a missed term or a school change, finds one subject much harder than the rest, or is ahead and bored by the pace of a group. It's also the simplest option for families who want a private online tutor for school subjects without the travel of a home tutor.",
        "It's less necessary when a student is already keeping up comfortably and only wants extra practice papers. The free counselling call is the place to work out which situation applies.",
      ],
    },
  ],
  vetting: true,
  enrol: true,
  faqs: [
    {
      question: "How do I book one-to-one online tuition?",
      answer: "Fill in the short form on this page or message us on WhatsApp. A counsellor sets up the free learning-gap assessment, then a demo class with a matched mentor. You choose a plan and schedule after the demo.",
    },
    {
      question: "Is there a demo for personalised one-to-one tuition?",
      answer: "Yes. {demo} You see how the mentor teaches your child before paying for any tuition plan.",
    },
    {
      question: "How much does one-to-one online tuition cost?",
      answer: "It's charged per hour and depends on the class: Classes 3–5 {fee:4}; Classes 6–8 {fee:7}; Classes 9–10 {fee:9}; Classes 11–12 {fee:11}.",
    },
    {
      question: "Is one-to-one online tuition as good as a home tutor?",
      answer: "It gives the same individual attention as a home tutor. The differences are practical: no travel, a wider choice of mentors for the subject and board, a shared whiteboard, and notes after class. Some younger children need a parent nearby for the first few sessions.",
    },
  ],
};

const REMEDIAL: CommercialContent = {
  keywords: [
    "online tuition for weak students",
    "best tuition for weak students",
    "personal tutor for weak students",
    "online tuition for slow learners",
    "online classes for students with learning gaps",
    "individual tuition for struggling students",
  ],
  fees: {
    from: 3,
    to: 12,
    heading: "Remedial tuition fees",
    intro: "Remedial support is taught one-to-one and charged at the same hourly rate as all our tuition. There is no extra charge for the assessment.",
  },
  sections: [
    {
      eyebrow: "A different starting point",
      heading: "Online tuition for students who are finding school hard",
      paragraphs: [
        "Parents often search for 'tuition for weak students' or 'online tuition for slow learners'. We avoid those labels with children, because in our experience a student who is struggling is rarely weak overall — they are usually missing a few specific concepts from earlier classes, and everything built on top of those concepts stops making sense.",
        "That is why remedial tuition here starts with a learning-gap assessment instead of the current chapter. Once the missing pieces are clear, a personal tutor works through them one at a time, at a pace the student can actually keep up with, before returning to the school syllabus.",
      ],
      points: [
        { title: "Individual, never a batch", detail: "A struggling student often stays quiet in a group. One-to-one removes the fear of asking 'basic' questions." },
        { title: "Earlier concepts first", detail: "If Class 8 fractions are the real problem, that's where sessions begin — even for a Class 10 student." },
        { title: "Small, visible wins", detail: "Progress is tracked topic by topic, so the student and parent see improvement before exams do." },
        { title: "Patience built into the plan", detail: "Pace follows the student. Nothing moves on until a method holds on new questions." },
      ],
    },
    choose(
      [
        { title: "Does the tutor diagnose before teaching?", detail: "More hours of the same teaching rarely help. Look for someone who first finds where the understanding broke." },
        { title: "Is it one-to-one?", detail: "Students with learning gaps need the lesson to adjust to them, which a batch can't do." },
        { title: "Does the tutor explain without judgement?", detail: "Watch the demo class: a good tutor makes it easy for your child to say 'I don't get it'." },
        { title: "Will you see progress by topic?", detail: "Ask how the tutor will show you what has been fixed, not just the next test score." },
      ],
      "Choosing the right tuition for a student who is struggling",
      "Whatever you choose, these are the questions worth asking:",
    ),
  ],
  vetting: false,
  enrol: true,
  faqs: [
    {
      question: "What is the best tuition for weak students?",
      answer: "The most useful tuition for a student who is struggling is one-to-one and starts by finding the specific concepts that are missing, rather than repeating the current chapter. Ask any tutor how they will diagnose the gaps before they start teaching.",
    },
    {
      question: "Can online tuition work for slow learners?",
      answer: "Yes, when it is one-to-one and paced to the student. Online sessions let the mentor slow down, repeat and use the shared whiteboard without other students waiting. For learning disabilities that need clinical support, we'll say so honestly and suggest a specialist.",
    },
    {
      question: "How much does remedial tuition cost?",
      answer: "The same hourly rate as all our tuition, by class: Classes 3–5 {fee:4}; Classes 6–8 {fee:7}; Classes 9–10 {fee:9}; Classes 11–12 {fee:11}. The assessment is free.",
    },
  ],
};

// --- Classes ----------------------------------------------------------------

const CLASS_10: CommercialContent = {
  keywords: [
    "best online tuition for class 10",
    "online tuition classes for class 10",
    "online tuition for class 10 CBSE",
    "best online classes for class 10 CBSE",
    "one to one online tuition for class 10",
    "personal online tutor for class 10",
    "online tuition for all subjects class 10",
    "online tuition admission for class 10",
    "CBSE online tuition for class 10",
    "ICSE online tuition for class 10",
  ],
  title: "Online Tuition for Class 10 CBSE & ICSE — 1-to-1 Tutor",
  metaDescription:
    "One-to-one online tuition classes for Class 10 CBSE and ICSE with a personal tutor for maths, science and all subjects. See hourly fees, book a demo class and start with a free gap assessment.",
  h1: "Online Tuition for Class 10 (CBSE & ICSE), 1-to-1",
  fees: {
    from: 9,
    to: 10,
    heading: "Class 10 online tuition fees",
    intro: "Class 10 one-to-one tuition is charged per hour. Most Class 10 families book 2–3 hours a week per subject, and more in the months before the board exam.",
  },
  sections: [
    choose(
      [
        { title: "One-to-one, not a batch of 30", detail: "Board-year doubts are specific. In a batch the class moves on; with a personal online tutor the session stops until the doubt is cleared." },
        { title: "Board match: CBSE or ICSE", detail: "CBSE Class 10 is NCERT-based and asks many competency-based questions (case studies, assertion–reason, source-based). ICSE rewards longer, well-structured written answers. The tutor should teach to your board's paper." },
        { title: "Gaps found before the syllabus race", detail: "Most Class 10 difficulty comes from Class 8–9 concepts. Ask whether the tutor checks those first — our free assessment does." },
        { title: "Board-style practice built in", detail: "Sample papers, previous years' questions and answer-writing feedback should be part of the plan, not an extra." },
        { title: "Clear hourly fees", detail: "Compare the real monthly cost, not just a headline. Our Class 10 fees are listed below." },
        { title: "A demo before admission", detail: "Watch one class. If your child doesn't understand the tutor in the demo, they won't in the board year either." },
      ],
      "How to choose the best online classes for Class 10 CBSE",
      "Class 10 is the first board exam, so parents compare options carefully. Instead of asking which platform calls itself the best, compare them on these points:",
    ),
    {
      eyebrow: "All subjects",
      heading: "One-to-one online tuition for all Class 10 subjects",
      paragraphs: [
        "Class 10 students can take one-to-one tuition in Maths, Science, English and Social Science, and in Computer Applications where the school offers it. Each subject has its own matched mentor, because a strong maths tutor is not automatically the right person for history answer-writing. A counsellor coordinates the timetable so subjects don't clash and the total hours stay realistic.",
        "Many families start with the one or two subjects the assessment flags — usually Maths or Science — and add others later. Hours can be shifted between subjects as the board exam approaches.",
      ],
      links: [
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online science tuition", href: "/online-tuition/science" },
        { label: "Online social science tuition", href: "/online-tuition/social-science" },
        { label: "Online English tuition", href: "/online-tuition/english" },
        { label: "CBSE online tuition", href: "/online-tuition/cbse" },
        { label: "ICSE online tuition", href: "/online-tuition/icse" },
      ],
    },
    {
      eyebrow: "Admission",
      heading: "Online tuition admission for Class 10: when to join",
      paragraphs: [
        "You can join at any point in the year. Joining in April–July leaves time to fix foundation gaps from Class 9 before new chapters pile up. Joining in August–November focuses on completing the syllabus well and preparing for pre-boards. Joining after December concentrates on revision, sample papers and answer-writing under time pressure — still worthwhile, but with less room to rebuild weak concepts.",
        "Admission takes a few days: a free counselling call, the free learning-gap assessment, a demo class with the matched mentor, then choosing a plan and timetable.",
      ],
    },
  ],
  vetting: true,
  enrol: true,
  faqs: [
    feeFaq(10, "Class 10"),
    demoFaq("Class 10"),
    {
      question: "How do I take admission for Class 10 online tuition?",
      answer: "Share the class, subject and board in the form on this page or on WhatsApp. After a free counselling call and learning-gap assessment, you attend a demo class with the matched mentor and then choose a plan and timetable. Sessions can start within days.",
    },
    {
      question: "Do you offer ICSE online tuition for Class 10?",
      answer: "Yes. ICSE Class 10 students are matched with mentors who teach the CISCE syllabus, including separate Physics, Chemistry and Biology papers and the longer written answers ICSE expects.",
    },
    {
      question: "Will my child have the same personal online tutor all year?",
      answer: "Yes. A Class 10 student stays with the same mentor for a subject, so the tutor knows their weak chapters and exam habits. You can ask for a change at any time if the fit isn't right.",
    },
    {
      question: "Can one tutor teach all Class 10 subjects?",
      answer: "Each subject gets a mentor who specialises in it. One counsellor coordinates all of them, so you still have a single point of contact.",
    },
  ],
};

const CLASS_9: CommercialContent = {
  keywords: [
    "online tuition for class 9",
    "best online tuition for class 9 CBSE",
    "online tuition classes for class 9",
    "personal tutor for class 9 CBSE",
    "join online tuition classes for class 9",
    "CBSE online tuition for class 9",
  ],
  title: "Online Tuition for Class 9 CBSE — Personal 1-to-1 Tutor",
  metaDescription:
    "Online tuition classes for Class 9 CBSE, ICSE and State boards with a personal one-to-one tutor. Fix foundation gaps before Class 10. See fees, book a demo, free gap assessment.",
  fees: {
    from: 9,
    to: 10,
    heading: "Class 9 online tuition fees",
    intro: "Class 9 is charged at the secondary-school hourly rate. Two hours a week per subject is a common starting point.",
  },
  sections: [
    {
      eyebrow: "Why Class 9",
      heading: "Class 9 is the cheapest year to fix gaps",
      paragraphs: [
        "Class 9 feels like a year without a board exam, so problems are easy to postpone. But the concepts taught now — algebra and polynomials, coordinate geometry, motion and force, atoms and molecules — are exactly what the Class 10 syllabus assumes. A gap left in Class 9 costs far more time to fix in the board year.",
        "For CBSE, Class 9 was also restructured for 2026-27 with new NCERT books, regrouped Science themes and new Maths chapters, and an optional Advanced Level course in Maths and Science. A personal tutor who follows the current syllabus keeps the student on the right books and chapters from the start.",
      ],
    },
    choose(
      [
        { title: "Teaches to the current CBSE books", detail: "Check the tutor knows the 2026-27 Class 9 chapters, not last year's list." },
        { title: "Builds habits, not just marks", detail: "Class 9 is when regular practice and neat working become routine. Ask how the tutor sets and checks practice." },
        { title: "Starts from an assessment", detail: "A student entering Class 9 may still have Class 7–8 gaps in fractions, integers or grammar. These should be found first." },
        { title: "One-to-one attention", detail: "A personal tutor for Class 9 CBSE can adjust the pace every session; a batch can't." },
      ],
      "How to choose the best online tuition for Class 9 CBSE",
      "When comparing Class 9 tuition, look for these:",
    ),
    {
      eyebrow: "Joining",
      heading: "How to join online tuition classes for Class 9",
      paragraphs: [
        "There's no fixed admission date. A parent fills in the form or messages on WhatsApp, a counsellor calls back, the student takes the free learning-gap assessment, and then attends a demo class with the matched mentor. After the demo you choose a plan and a weekly timetable — typically after school on weekdays or at weekends.",
      ],
    },
  ],
  vetting: true,
  enrol: true,
  faqs: [
    feeFaq(9, "Class 9"),
    demoFaq("Class 9"),
    {
      question: "Can I get a personal tutor for Class 9 CBSE?",
      answer: "Yes. Each Class 9 CBSE student is matched with a mentor for each subject and stays with them, so sessions follow the student's own CBSE syllabus and pace.",
    },
    {
      question: "Is Class 9 too early to start tuition?",
      answer: "No — it's often the best time. Class 10 builds directly on Class 9 concepts, and fixing gaps without board-exam pressure takes fewer hours.",
    },
  ],
};

const lowerClass = (n: number, extra: Partial<CommercialContent> & { keywords: string[]; sections: CommercialSection[]; faqs: Faq[] }): CommercialContent => {
  const group = n <= 5 ? [3, 5] : n <= 8 ? [6, 8] : [11, 12];
  return {
    fees: {
      from: group[0],
      to: group[1],
      heading: `Class ${n} online tuition fees`,
      intro: `Class ${n} one-to-one tuition is charged per hour at the Classes ${group[0]}–${group[1]} rate.`,
    },
    vetting: true,
    enrol: true,
    ...extra,
    faqs: [...extra.faqs, feeFaq(n, `Class ${n}`), demoFaq(`Class ${n}`)],
  };
};

const CLASS_8 = lowerClass(8, {
  keywords: ["online tuition for class 8", "best online tuition for class 8", "online private tutor for class 8"],
  title: "Online Tuition for Class 8 — Private 1-to-1 Tutor",
  sections: [
    {
      eyebrow: "Class 8",
      heading: "What a private online tutor does in Class 8",
      paragraphs: [
        "Class 8 is the last year before the board track begins. Algebraic expressions, linear equations, exponents and mensuration in maths, and force, friction and chemical effects in science, are the foundations Class 9 assumes. A private online tutor for Class 8 uses this year to close any earlier gaps and to build the habit of showing full working — a habit board exams will reward later.",
        "Sessions follow the school syllabus week by week, with extra time on whichever topics the assessment flags. Because it's one-to-one, a student who is ahead can move to Class 9 topics early.",
      ],
    },
    choose(
      [
        { title: "Foundation first", detail: "Check the tutor will revisit Class 6–7 basics if the assessment finds gaps there." },
        { title: "Syllabus-aligned", detail: "The tutor should follow your school's books and term plan, not a generic course." },
        { title: "Encourages questions", detail: "At 13, many students stop asking in class. A good private tutor makes questions normal again." },
      ],
      "Choosing the best online tuition for Class 8",
      "Three things matter most in Class 8:",
    ),
  ],
  faqs: [
    {
      question: "Is a private online tutor useful for Class 8?",
      answer: "Yes, especially in maths and science. Class 8 builds the base for the board-track years, and a one-to-one tutor can fix gaps before they become Class 9 and 10 problems.",
    },
  ],
});

const CLASS_7 = lowerClass(7, {
  keywords: ["online tuition for class 7"],
  sections: [
    {
      eyebrow: "Class 7",
      heading: "Online tuition for Class 7: building confidence with harder ideas",
      paragraphs: [
        "Class 7 introduces integers, rational numbers, simple equations and the first real algebra, along with more abstract science such as heat, acids and bases, and motion. Students who were comfortable in primary school sometimes start to struggle here without anyone noticing. One-to-one online tuition catches that early: the mentor sees exactly which step goes wrong and fixes it before the next chapter depends on it.",
        "Sessions are short and focused for this age — usually an hour — and mix explanation, guided practice on the shared whiteboard and a few independent questions to check the idea has stuck.",
      ],
    },
  ],
  faqs: [
    {
      question: "How many hours of online tuition does a Class 7 student need?",
      answer: "Most Class 7 students do well with one or two hours a week per subject. The assessment helps decide; more hours are only suggested if there are several gaps to close.",
    },
  ],
});

const CLASS_6 = lowerClass(6, {
  keywords: ["online tuition for class 6"],
  sections: [
    {
      eyebrow: "Class 6",
      heading: "Online tuition for Class 6: the move from primary to middle school",
      paragraphs: [
        "Class 6 is a change of gear. Subjects split out, textbooks get longer, and maths moves from calculation towards ideas like fractions and decimals as numbers, ratio and basic geometry. Some students adjust easily; others need help to keep up with the new pace and the volume of reading.",
        "One-to-one online tuition for Class 6 focuses on two things: making sure core maths and English skills are secure, and building simple study habits — reading the question, showing working, and revising a little each week. The mentor follows the school's own books, so tuition supports what happens in class instead of competing with it.",
      ],
    },
  ],
  faqs: [
    {
      question: "Is online tuition suitable for a Class 6 child?",
      answer: "Yes. Sessions are kept to an hour, use a shared whiteboard the child can write on, and a parent is welcome to sit in, especially for the first few classes.",
    },
  ],
});

const CLASS_5 = lowerClass(5, {
  keywords: ["online tuition for class 5"],
  sections: [
    {
      eyebrow: "Class 5",
      heading: "Online tuition for Class 5: secure basics before middle school",
      paragraphs: [
        "Class 5 is when gaps in reading, times tables, place value and fractions start to show, because Class 6 assumes them. A patient one-to-one tutor can find and fix those basics while the child still enjoys learning. Sessions are interactive — the child writes and draws on the whiteboard — and parents get a clear picture of what has been covered.",
      ],
    },
  ],
  faqs: [],
});

const CLASS_11 = lowerClass(11, {
  keywords: ["online tuition for class 11"],
  sections: [
    {
      eyebrow: "Class 11",
      heading: "Online tuition for Class 11: managing the jump from Class 10",
      paragraphs: [
        "Class 11 is widely the hardest step in school. Physics starts using vectors and calculus, chemistry introduces mole concept, thermodynamics and organic basics, and maths moves to functions, sequences and limits — all at once, often alongside entrance-exam coaching. Students who scored well in Class 10 can find themselves lost by the first unit test.",
        "One-to-one online tuition for Class 11 helps by slowing down exactly where the jump happens and connecting new ideas to what the student already knows. Fees for Classes 11–12 are quoted as a range because the hourly rate depends on subject combination and exam goals, which the counsellor confirms.",
      ],
    },
  ],
  faqs: [],
});

const CLASS_12 = lowerClass(12, {
  keywords: ["online tuition for class 12"],
  sections: [
    {
      eyebrow: "Class 12",
      heading: "Online tuition for Class 12: board exam and entrance preparation together",
      paragraphs: [
        "Class 12 students juggle board exams, practicals and often JEE, NEET or CUET preparation. One-to-one online tuition lets the mentor split time sensibly — board-style answer writing for one chapter, problem-solving speed for another — based on where marks are actually being lost. Sessions fit around school and coaching, including late evenings and weekends.",
      ],
    },
  ],
  faqs: [],
});

// --- Subjects ---------------------------------------------------------------

const MATHS: CommercialContent = {
  keywords: [
    "online maths tuition for class 10",
    "online maths tutor for class 9",
    "personal maths tutor online",
    "one to one maths tuition online",
    "private maths tutor online for class 10",
    "online tutor to improve maths marks",
    "remedial maths",
    "remedial math tuition online",
  ],
  title: "Online Maths Tuition — Personal 1-to-1 Maths Tutor",
  fees: {
    from: 3,
    to: 12,
    heading: "Online maths tuition fees",
    intro: "Maths tuition is charged per hour at the rate for the student's class. Class 9 and 10 students commonly book 2–3 hours a week.",
  },
  sections: [
    {
      eyebrow: "Inside a session",
      heading: "What an hour with a personal maths tutor looks like",
      paragraphs: [
        "Every one-to-one maths session follows the same simple pattern, tuned to the student. It's how a mentor makes sure an hour of maths tuition ends with something the student can do on their own.",
      ],
      points: [
        { title: "Warm-up from last time (5 min)", detail: "One question on the previous topic. If it's shaky, that comes first — no new chapter on a weak base." },
        { title: "Find the exact sticking point", detail: "The student attempts a problem; the mentor watches the working and finds the step that goes wrong." },
        { title: "Teach on the whiteboard", detail: "The idea is explained, then the student writes the next step themselves on the shared board." },
        { title: "Guided, then independent practice", detail: "A few questions with hints, then a few without. This is where the method actually sticks." },
        { title: "Board-style question (Class 9–12)", detail: "One question in exam format, marked the way the board marks it, step by step." },
        { title: "Notes and practice set", detail: "Session notes can be shared as a PDF, with a short practice set before the next class." },
      ],
    },
    {
      eyebrow: "Improving marks",
      heading: "How an online maths tutor helps improve maths marks",
      paragraphs: [
        "When maths marks are low, the cause is usually one of a small number of things — and each has a different fix. A tutor who just does more questions with the student treats all of them the same way.",
      ],
      points: [
        { title: "A missing earlier concept", detail: "A Class 10 student stuck on quadratics may really be stuck on factorising from Class 9. Fix: go back, then forward." },
        { title: "Skipped steps", detail: "CBSE and ICSE award marks for working. Students who jump to answers lose marks even when they're right." },
        { title: "Calculation slips", detail: "Sign errors and arithmetic mistakes cost marks on easy questions. Fix: checking routines, practised until automatic." },
        { title: "Misreading the question", detail: "Especially in word problems and case-based questions. Fix: underline, restate, then solve." },
        { title: "Running out of time", detail: "Fix: timed practice on mixed papers in the last months, once concepts are secure." },
      ],
    },
    {
      eyebrow: "Remedial maths",
      heading: "Remedial maths for students who have fallen behind",
      paragraphs: [
        "Remedial maths is maths tuition that starts below the current chapter. If the assessment shows gaps in fractions, integers or basic algebra, the maths tutor rebuilds those first — often in just a few sessions — before returning to the class syllabus. It's the same one-to-one session, simply starting at the right place. Parents worried that their child is weak in maths can read our guide for parents or see how our remedial classes work.",
      ],
      links: [
        { label: "My child is weak in maths — what should I do?", href: "/blog/my-child-is-weak-in-maths-what-should-i-do" },
        { label: "Remedial classes, one-to-one", href: "/remedial-classes" },
        { label: "Online maths tuition for Class 10", href: "/online-tuition/class-10" },
      ],
    },
  ],
  vetting: true,
  enrol: true,
  faqs: [
    {
      question: "How much does online maths tuition for Class 10 cost?",
      answer: "Maths is charged at the hourly rate for the student's class. For Class 10 that is {fee:10}. Two one-hour sessions a week is roughly 8 hours a month.",
    },
    demoFaq("maths"),
    {
      question: "Can an online maths tutor really help my child score better?",
      answer: "A good maths tutor helps by fixing the specific reason marks are lost — a missing concept, skipped steps, careless errors or time pressure. We don't promise a score, but progress is tracked topic by topic so you can see what has improved.",
    },
    {
      question: "What is remedial maths?",
      answer: "Remedial maths means rebuilding the earlier concepts a student missed — such as fractions, integers or basic algebra — so the current syllabus starts to make sense. At Remedial One it is taught one-to-one, starting from a free learning-gap assessment.",
    },
  ],
};

const SCIENCE: CommercialContent = {
  keywords: ["online science tuition for class 10", "private science tutor online"],
  title: "Online Science Tuition for Class 10 — 1-to-1 Science Tutor",
  fees: { from: 5, to: 10, heading: "Online science tuition fees", intro: "Science tuition is charged per hour at the student's class rate." },
  sections: [
    {
      eyebrow: "Class 10 science",
      heading: "Class 10 science: three subjects in one paper",
      paragraphs: [
        "CBSE Class 10 Science combines chemistry (reactions, acids and bases, metals, carbon compounds), biology (life processes, control and coordination, heredity) and physics (light, electricity, magnetic effects) in one paper. A student can be comfortable with biology and lost in electricity, and a single overall mark hides that. The assessment separates the three, so the science tutor spends time where it's needed.",
        "A private science tutor online also helps with the parts students find hardest to practise alone: drawing and labelling diagrams, balancing equations, and writing answers to case-based and assertion–reason questions in the form the board expects. ICSE students, who sit separate Physics, Chemistry and Biology papers, are matched with mentors for each.",
      ],
    },
  ],
  vetting: true,
  enrol: true,
  faqs: [
    { question: "How much is online science tuition for Class 10?", answer: "Science is charged at the Class 10 hourly rate: {fee:10}." },
    demoFaq("science"),
    {
      question: "Can one science tutor cover physics, chemistry and biology for Class 10?",
      answer: "For CBSE Class 10, yes — one science mentor covers all three, as the board does. If the assessment shows a big gap in one area, a specialist mentor can take those sessions.",
    },
  ],
};

const subjectSimple = (
  keywords: string[],
  from: number,
  to: number,
  label: string,
  section: CommercialSection,
  faqs: Faq[],
  feeClass: number,
): CommercialContent => ({
  keywords,
  fees: { from, to, heading: `Online ${label} tuition fees`, intro: `${label[0].toUpperCase()}${label.slice(1)} tuition is charged per hour at the rate for the student's class.` },
  sections: [section],
  vetting: true,
  enrol: false,
  faqs: [...faqs, { question: `How much does online ${label} tuition cost?`, answer: `It's charged per hour by class. For example, Class ${feeClass} is {fee:${feeClass}}.` }, demoFaq(label)],
});

const PHYSICS = subjectSimple(
  ["online physics tutor for class 9", "online physics tuition class 11"],
  9,
  12,
  "physics",
  {
    eyebrow: "Class 9 and Class 11",
    heading: "Physics tuition at the two hardest jumps: Class 9 and Class 11",
    paragraphs: [
      "Class 9 is where physics first becomes numerical: motion, force and laws of motion, gravitation, work and energy, and sound. Students who memorise formulas without understanding units and graphs struggle here. An online physics tutor for Class 9 slows down on free-body thinking, unit conversion and reading graphs, which everything later depends on.",
      "Class 11 is a bigger jump. Physics now uses vectors, basic calculus and trigonometry, and topics like kinematics, laws of motion and rotational motion are tested with multi-step problems. One-to-one online physics tuition for Class 11 connects each new tool to the physics it describes, so the maths stops getting in the way.",
    ],
  },
  [
    {
      question: "Do you have an online physics tutor for Class 9?",
      answer: "Yes. Class 9 physics is usually taught within science for CBSE, but students who need focused help with motion, force or work and energy can have dedicated physics sessions.",
    },
  ],
  11,
);

const CHEMISTRY = subjectSimple(
  ["online chemistry tuition for class 10"],
  9,
  12,
  "chemistry",
  {
    eyebrow: "Class 10 chemistry",
    heading: "Online chemistry tuition for Class 10",
    paragraphs: [
      "In CBSE, Class 10 chemistry sits inside the Science paper; in ICSE it is a separate Chemistry paper with more depth in stoichiometry, analytical chemistry and organic compounds. Either way, the chapters students find hardest — chemical equations, acids, bases and salts, metals and non-metals, and carbon compounds — are the ones where understanding beats memorising. Sessions focus on why reactions happen, balancing equations step by step, and writing exact, mark-scoring answers.",
    ],
  },
  [
    {
      question: "Is chemistry tuition for Class 10 separate from science tuition?",
      answer: "For ICSE students, yes — chemistry is its own paper. For CBSE students it is part of science, but you can book focused chemistry sessions if that's where the gaps are.",
    },
  ],
  10,
);

const BIOLOGY = subjectSimple(
  ["online biology tuition for class 10"],
  9,
  12,
  "biology",
  {
    eyebrow: "Class 10 biology",
    heading: "Online biology tuition for Class 10",
    paragraphs: [
      "Class 10 biology — life processes, control and coordination, how organisms reproduce, and heredity — is heavy on diagrams and on explaining processes in order. Students often know the labels but lose marks explaining how the process works. A one-to-one biology tutor has the student narrate each process and draw it on the whiteboard until the explanation is complete, which is exactly what board answers need. ICSE students, who take a separate Biology paper, get mentors familiar with its longer answers.",
    ],
  },
  [],
  10,
);

const ENGLISH = subjectSimple(
  ["online English tuition for class 8"],
  3,
  12,
  "English",
  {
    eyebrow: "Class 8 English",
    heading: "Online English tuition for Class 8",
    paragraphs: [
      "By Class 8, English marks depend less on grammar rules and more on writing: formal letters, notices, essays and answers to literature questions that need evidence from the text. Those skills only improve with feedback on the student's own writing. In one-to-one English tuition the mentor reads the student's drafts live, shows exactly what to change, and the student rewrites it there and then.",
    ],
  },
  [],
  8,
);

const COMPUTER_SCIENCE = subjectSimple(
  ["online computer science tutor for students"],
  9,
  12,
  "computer science",
  {
    eyebrow: "Programming help",
    heading: "An online computer science tutor who codes alongside the student",
    paragraphs: [
      "Computer science is easiest to learn with someone watching the code being written. The mentor and student work on the same problem together, so a misunderstanding about loops, lists or functions is caught at the line where it happens. Sessions follow the school syllabus — commonly Python for CBSE Classes 11–12 and Java for ICSE — and include theory, practical files and project work.",
    ],
  },
  [],
  11,
);

const SOCIAL_SCIENCE = subjectSimple(
  ["online social science tuition class 10"],
  5,
  10,
  "social science",
  {
    eyebrow: "Class 10 SST",
    heading: "Online social science tuition for Class 10",
    paragraphs: [
      "Class 10 Social Science spans history, geography, political science and economics, and it rewards structured answers and map work more than memory alone. One-to-one tuition helps students build chapter summaries they actually remember, practise source-based and case-based questions, and write answers in the point-wise format examiners look for. Map practice is done on the shared whiteboard.",
    ],
  },
  [],
  10,
);

// --- Cities -------------------------------------------------------------------

type CityNotes = { class9?: string; class11?: string; /** Extra search phrases with real volume, e.g. "home tutor in Patna". */ also?: string[] };

// "People also search for" on city queries is class-qualified
// ("online tuition classes in delhi for class 9"), so each city page owns
// those variants and answers them in a section and FAQs.
const city = (name: string, keyword: string, notes: CityNotes = {}): CommercialContent => ({
  keywords: [keyword, ...(notes.also ?? []), ...[9, 10, 11, 12].map((n) => `${keyword} for class ${n}`)],
  fees: {
    from: 3,
    to: 12,
    heading: `Online tuition fees in ${name}`,
    intro: `Families in ${name} pay the same published hourly fee as everywhere else, with no travel charges.`,
  },
  sections: [
    {
      eyebrow: "Class 9 and Class 11",
      heading: `Online tuition classes in ${name} for Class 9 and Class 11`,
      paragraphs: [
        `Class 9 and Class 11 are the two years where the syllabus jumps the most, and where gaps that were manageable earlier start costing marks. They are also the years many ${name} families look for a tutor, so here is what one-to-one sessions cover in each.`,
      ],
      points: [
        {
          title: "Class 9: build the base for the Class 10 board",
          detail: `Class 9 brings in algebra with polynomials, coordinate geometry, proofs in geometry, and a science course that starts to separate into physics, chemistry and biology. Most of Class 10 builds directly on these chapters. Sessions start with a gap check on Class 8 basics, then follow the school's chapter order.${notes.class9 ? " " + notes.class9 : ""} The fee for Class 9 is {fee:9}.`,
        },
        {
          title: "Class 11: the biggest step up in school",
          detail: `Class 11 Physics, Chemistry, Maths and Biology are far more abstract than Class 10, and the Class 12 syllabus and entrance exams assume them. A one-to-one mentor keeps pace with school, fills the Class 10 gaps that show up (algebra, trigonometry, basic chemistry) and practises numericals every week.${notes.class11 ? " " + notes.class11 : ""} The fee for Class 11 is {fee:11}.`,
        },
      ],
      links: [
        { label: "Class 9 online tuition", href: "/online-tuition/class-9" },
        { label: "Class 11 online tuition", href: "/online-tuition/class-11" },
        { label: "Class 10 online tuition", href: "/online-tuition/class-10" },
        { label: "Class 12 online tuition", href: "/online-tuition/class-12" },
      ],
    },
  ],
  vetting: true,
  enrol: true,
  faqs: [
    {
      question: `Do you offer online tuition classes in ${name} for Class 9?`,
      answer: `Yes. Class 9 students in ${name} get a one-to-one mentor for Maths, Science, English or Social Science, matched to their board. Sessions start with a learning-gap assessment and follow the school's chapter order, so Class 10 starts on solid ground.${notes.class9 ? " " + notes.class9 : ""} The fee for Class 9 is {fee:9}.`,
    },
    {
      question: `Do you offer online tuition classes in ${name} for Class 11?`,
      answer: `Yes. Class 11 students in ${name} can take one-to-one Physics, Chemistry, Maths, Biology, Computer Science or English, with a mentor for their board. Sessions keep pace with school and close Class 10 gaps early, because Class 12 and the entrance exams build on Class 11.${notes.class11 ? " " + notes.class11 : ""} The fee for Class 11 is {fee:11}.`,
    },
    demoFaq(name),
  ],
});

// --- Registry -------------------------------------------------------------------

export const commercialContent: Record<string, CommercialContent> = {
  "/online-tuition": CORE,
  "/one-to-one-tuition": ONE_TO_ONE,
  "/remedial-classes": REMEDIAL,
  "/online-tuition/class-5": CLASS_5,
  "/online-tuition/class-6": CLASS_6,
  "/online-tuition/class-7": CLASS_7,
  "/online-tuition/class-8": CLASS_8,
  "/online-tuition/class-9": CLASS_9,
  "/online-tuition/class-10": CLASS_10,
  "/online-tuition/class-11": CLASS_11,
  "/online-tuition/class-12": CLASS_12,
  "/online-tuition/maths": MATHS,
  "/online-tuition/science": SCIENCE,
  "/online-tuition/physics": PHYSICS,
  "/online-tuition/chemistry": CHEMISTRY,
  "/online-tuition/biology": BIOLOGY,
  "/online-tuition/english": ENGLISH,
  "/online-tuition/computer-science": COMPUTER_SCIENCE,
  "/online-tuition/social-science": SOCIAL_SCIENCE,
  "/online-tuition/delhi": city("Delhi", "online tuition classes in Delhi", {
    class9: "Most Delhi schools are CBSE, so sessions follow the NCERT chapters and the current CBSE Class 9 syllabus.",
    class11: "For Delhi students aiming at Delhi University, Class 11 concepts also feed the CUET-UG domain subjects taken after Class 12.",
  }),
  "/online-tuition/hyderabad": city("Hyderabad", "online tuition classes in Hyderabad"),
  "/online-tuition/mumbai": city("Mumbai", "online tuition classes in Mumbai"),
  "/online-tuition/bengaluru": city("Bengaluru", "online tuition in Bangalore", { also: ["online tuition classes in Bengaluru", "home tuition in Bangalore", "home tutor in Bangalore"] }),
  "/online-tuition/chennai": city("Chennai", "online tuition classes in Chennai"),
  "/online-tuition/kolkata": city("Kolkata", "online tuition classes in Kolkata"),
  "/online-tuition/pune": city("Pune", "online tuition classes in Pune"),
  "/online-tuition/ahmedabad": city("Ahmedabad", "online tuition classes in Ahmedabad"),
  // Batch 1 (Dec 2026): ranked by "home tuition / home tutor in {city}" searches (docs/seo/city-expansion-research.md).
  "/online-tuition/patna": city("Patna", "home tuition in Patna", { also: ["home tutor in Patna", "online tuition in Patna"], class9: "For Bihar Board students, sessions follow the BSEB textbooks and prepare for the Matric exam held in February.", class11: "For BSEB students, Intermediate Science sessions follow the board textbooks while building the base for JEE or NEET." }),
  "/online-tuition/lucknow": city("Lucknow", "home tuition in Lucknow", { also: ["home tutor in Lucknow", "online tuition in Lucknow"], class9: "Lucknow students on ICSE get practice in the fuller written answers ICSE papers expect.", class11: "ISC, CBSE and UP Board Class 11 differ in chapter order, so sessions follow the student's own board." }),
  "/online-tuition/kanpur": city("Kanpur", "home tuition in Kanpur", { also: ["home tutor in Kanpur", "online tuition in Kanpur"], class11: "Many Kanpur students aim at JEE, so Class 11 sessions add JEE-style numericals once board concepts are secure." }),
  "/online-tuition/noida": city("Noida", "home tuition in Noida", { also: ["home tutor in Noida", "online tuition in Noida"], class9: "Most Noida schools are CBSE, so sessions follow the NCERT chapters and the current CBSE Class 9 syllabus.", class11: "For students aiming at Delhi University, Class 11 concepts also feed the CUET-UG domain subjects taken after Class 12." }),
  "/online-tuition/jaipur": city("Jaipur", "home tuition in Jaipur", { also: ["home tutor in Jaipur", "online tuition in Jaipur"], class9: "RBSE students follow the Rajasthan Board textbooks; CBSE students follow NCERT." }),
  "/online-tuition/indore": city("Indore", "home tuition in Indore", { also: ["home tutor in Indore", "online tuition in Indore"], class9: "MP Board exams are held in February, so Class 10 revision plans start earlier than on March boards." }),
  "/online-tuition/chandigarh": city("Chandigarh", "home tuition in Chandigarh", { also: ["home tutor in Chandigarh", "home tuition in Mohali", "home tutor in Mohali"], class9: "Sessions follow CBSE in Chandigarh, PSEB in Mohali or BSEH in Panchkula, whichever is the student's board." }),
  "/online-tuition/dehradun": city("Dehradun", "home tuition in Dehradun", { also: ["home tutor in Dehradun", "online tuition in Dehradun"], class11: "ISC, CBSE and UBSE Class 11 differ in chapter order, so sessions follow the student's own board." }),
  "/online-tuition/ranchi": city("Ranchi", "home tuition in Ranchi", { also: ["home tutor in Ranchi", "online tuition in Ranchi"], class9: "JAC Matric exams are held in early February, so Class 10 revision plans start before the winter break." }),
  "/online-tuition/bhopal": city("Bhopal", "home tuition in Bhopal", { also: ["home tutor in Bhopal", "online tuition in Bhopal"], class9: "MP Board exams are held in February, so Class 10 revision plans start earlier than on March boards." }),
  "/online-tuition/gurugram": city("Gurugram", "home tuition in Gurgaon", { also: ["home tutor in Gurgaon", "home tuition in Gurugram", "online tuition in Gurgaon"], class11: "Students moving from IGCSE or IB to CBSE or ISC for Class 11 get a bridge plan for the topics the new board expects." }),
  "/online-tuition/ghaziabad": city("Ghaziabad", "home tuition in Ghaziabad", { also: ["home tutor in Ghaziabad", "online tuition in Ghaziabad"], class9: "Sessions follow CBSE NCERT chapters or the UP Board textbooks, whichever the student's school uses." }),
  "/online-tuition/bhubaneswar": city("Bhubaneswar", "home tuition in Bhubaneswar", { also: ["home tutor in Bhubaneswar", "online tuition in Bhubaneswar"], class11: "In Odisha, Class 11 moves from BSE Odisha to the CHSE +2 syllabus, so the first term closes the gaps that change creates." }),
  "/online-tuition/jabalpur": city("Jabalpur", "home tuition in Jabalpur", { also: ["home tutor in Jabalpur", "online tuition in Jabalpur"], class9: "MP Board exams are held in February, so Class 10 revision plans start earlier than on March boards." }),
  "/online-tuition/raipur": city("Raipur", "home tuition in Raipur", { also: ["home tutor in Raipur", "home tutor in Bhilai", "online tuition in Raipur"] }),
};

export function getCommercial(path: string): CommercialContent | undefined {
  return commercialContent[path];
}
