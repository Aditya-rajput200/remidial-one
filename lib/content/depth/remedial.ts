import type { Faq, RelatedLink, Step } from "@/lib/content/depth/types";

// Deep content for /remedial-classes. Pedagogy and process only: no outcome
// claims, no "students improve by X" numbers (we have no assessment dataset).

export const remedialDepth = {
  answer: {
    question: "What are remedial classes?",
    answer:
      "Remedial classes are targeted lessons that help a student catch up on specific concepts they missed or never fully understood. Unlike regular tuition, which follows the current chapter, remedial teaching starts by diagnosing which earlier concepts are missing, re-teaches those in the order they build on each other, and then reconnects the student to their current syllabus.",
  },
  cycle: {
    title: "The remedial teaching cycle",
    caption: "Remedial work loops back: re-assessment decides whether to move on or go round again on a topic.",
    steps: [
      { title: "Diagnose", description: "A topic-level assessment across the current class and the earlier topics it depends on." },
      { title: "Find the root gap", description: "Trace errors back to the lowest missing concept, which is often from an earlier class." },
      { title: "Re-teach in order", description: "Rebuild concepts foundation-first, with fresh explanations and examples." },
      { title: "Reconnect", description: "Return to the current chapter with the missing piece now in place." },
      { title: "Re-assess", description: "Check the gap has actually closed before moving on." },
    ] satisfies Step[],
  },
  comparison: {
    title: "Remedial classes vs regular tuition vs coaching",
    columns: ["Remedial classes", "Regular tuition", "Coaching institute"],
    rows: [
      { label: "Starting point", cells: ["A diagnosis of what's missing", "The current school chapter", "The coaching syllabus"] },
      { label: "Goes back to earlier classes?", cells: ["Yes, wherever the root gap is", "Rarely", "No"] },
      { label: "Pace", cells: ["Set by the student's gaps", "Set by the school timetable", "Set by the batch"] },
      { label: "Best for", cells: ["Students falling behind or with weak foundations", "Students who need homework support", "Students preparing for competitive exams who are already secure"] },
    ],
    caption: "General differences between the approaches. Individual tutors and institutes vary.",
  },
  bySubject: {
    heading: "Where remedial gaps usually start, by subject",
    intro: "Most catch-up work traces back to a small set of foundation topics in each subject.",
    items: [
      { subject: "Maths", href: "/online-tuition/maths", gap: "Fractions, negative numbers and algebraic manipulation from Classes 5–8, which every later chapter uses." },
      { subject: "Science (Classes 9–10)", href: "/online-tuition/science", gap: "Atoms and molecules, chemical equations, and reading motion graphs." },
      { subject: "Physics", href: "/online-tuition/physics", gap: "Vectors, free-body diagrams and the maths tools physics depends on." },
      { subject: "Chemistry", href: "/online-tuition/chemistry", gap: "The mole concept, atomic structure and bonding, before organic chemistry." },
      { subject: "Biology", href: "/online-tuition/biology", gap: "Cell biology and cell division, before genetics and biotechnology." },
      { subject: "English", href: "/online-tuition/english", gap: "Reading for inference and structuring written answers." },
    ],
  },
  priorities: {
    heading: "Where catch-up time earns the most marks",
    intro:
      "When time is limited, a remedial plan weighs two things together: how big the student's gap is in a unit, and how many marks that unit carries. These official CBSE Class 10 weightages show why a gap in Algebra or in Chemical Substances costs far more than one in a 5-mark unit.",
    charts: [["maths", 10], ["science", 10]] as const,
  },
  catchUp: {
    heading: "A realistic catch-up plan",
    paragraphs: [
      "Catching up is rarely about doing more hours. It's about doing the right hours in the right order. A student who is behind in Class 9 algebra usually doesn't need the Class 9 chapter repeated. They need the Class 7 and 8 algebra underneath it rebuilt, which is often faster than parents expect once it's targeted.",
      "A good remedial plan sets a realistic order: first the root gaps that affect the most chapters, then the current syllabus, then practice that mixes old and new. The plan is revisited after each re-assessment, so time moves on from a topic as soon as it's secure.",
      "Remedial classes are not a label. Gaps are normal and specific, and a strong student can have one in a single topic. Starting early, when the gap is still one topic and not a whole year, makes the biggest difference.",
    ],
  },
  faqs: [
    { question: "How long do remedial classes take?", answer: "It depends on how many root gaps there are and how far back they go. One weak topic can be closed in a few focused sessions, while gaps across several years take longer. The assessment gives a realistic plan before you commit." },
    { question: "Can remedial classes run alongside the current syllabus?", answer: "Yes. Most plans split time between rebuilding earlier gaps and keeping up with current chapters, so the student doesn't fall further behind while catching up." },
    { question: "Which classes and subjects do remedial classes cover?", answer: "Classes 3 to 12, across maths, science, physics, chemistry, biology, English, social science and computer science, for CBSE, ICSE, IGCSE, IB and State boards." },
  ] satisfies Faq[],
  related: [
    { label: "How the learning-gap assessment works", href: "/learning-gap-assessment" },
    { label: "Online tuition for every class and subject", href: "/online-tuition/all-classes-and-subjects" },
    { label: "Class 9 online tuition", href: "/online-tuition/class-9" },
    { label: "Class 11 online tuition", href: "/online-tuition/class-11" },
    { label: "Personalised learning", href: "/personalized-learning" },
  ] satisfies RelatedLink[],
  keywords: ["remedial classes", "remedial teaching", "remedial classes online", "catch up classes", "learning gap classes", "remedial tuition"],
};
