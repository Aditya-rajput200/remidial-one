import type { Fact, Faq, GapItem, Step } from "@/lib/content/depth/types";

// Deep content for the /online-tuition hub. Hub pages answer the broad
// question and route to the specific class, subject, board and city pages.

export const coreDepth = {
  answer: {
    question: "What is online tuition, and how is 1-to-1 online tuition different?",
    answer:
      "Online tuition is live teaching over video, outside school hours, for a specific class and subject. It comes in two main forms: group online classes, where one teacher teaches a batch, and 1-to-1 online tuition, where a tutor teaches one student. In 1-to-1 tuition the pace, examples and plan follow that student, which is what makes it suitable for fixing specific learning gaps.",
  },
  /** Quotable at-a-glance facts (AEO/GEO): every value mirrors the service as offered. */
  glance: [
    { label: "What it is", value: "Live, 1-to-1 online tuition: one mentor teaching one student over video" },
    { label: "Classes", value: "Class 3 to Class 12" },
    { label: "Subjects", value: "Maths, Science, Physics, Chemistry, Biology, English, Computer Science, Social Science" },
    { label: "Boards", value: "CBSE, ICSE/ISC, Cambridge IGCSE, IB (MYP and DP) and State boards" },
    { label: "First step", value: "A free, topic-level learning-gap assessment" },
    { label: "Progress tracking", value: "By chapter and topic, with re-assessment" },
    { label: "Where", value: "Online, from anywhere in India or abroad. No travel" },
  ] satisfies Fact[],
  stages: {
    title: "Online tuition by class: what each stage needs",
    columns: ["Classes 3–8", "Classes 9–10", "Classes 11–12"],
    rows: [
      { label: "Main goal", cells: ["Secure foundations before the secondary years", "Concept clarity and Class 10 board preparation", "Handle the jump in difficulty and prepare for Class 12 boards"] },
      { label: "Core subjects", cells: ["Maths, Science, English, Social Science", "Maths, Science (Physics, Chemistry, Biology), English, Social Science", "Maths, Physics, Chemistry, Biology, English, Computer Science"] },
      { label: "Common gaps", cells: ["Fractions, decimals, integers, reading comprehension", "Algebra, geometry proofs, chemical equations, numericals", "Calculus, mechanics, organic chemistry, long-answer writing"] },
      { label: "Exam ahead", cells: ["School exams; no board exam yet", "Class 10 board exam", "Class 12 board exam"] },
    ],
    caption: "General guide. Exact chapters follow the student's own board and textbook.",
  },
  signs: {
    heading: "Signs a student would benefit from online tuition",
    intro: "None of these means a student is weak. Each points to a specific gap that targeted 1-to-1 teaching can close.",
    items: [
      { title: "Marks dropping in one subject", detail: "Usually a single missed concept that later chapters depend on, not a general lack of ability." },
      { title: "Homework takes far longer than it should", detail: "The student is re-deriving basics each time instead of using them, which points to a foundation gap." },
      { title: "Understands in class, stuck in exams", detail: "Often a gap in application or answer writing rather than in the concept itself." },
      { title: "Avoiding a subject or topic", detail: "Reluctance often starts at the first topic that never quite made sense." },
      { title: "A big jump in class", detail: "Moving into Class 9 or Class 11 raises the difficulty sharply, and gaps from earlier years surface." },
      { title: "A change of board or school", detail: "Different syllabus order and answer style can leave a student missing topics the new class assumes." },
    ] satisfies GapItem[],
  },
  fees: {
    heading: "Online tuition fees: what decides the cost",
    paragraphs: [
      "Online tuition fees in India vary with the class, the subject, the number of sessions per week, and whether the goal is closing earlier gaps or revising for a board exam. Senior classes and specialised boards such as IB and IGCSE usually need more preparation per session than middle-school subjects.",
      "Because 1-to-1 tuition is planned around one student, the useful number is the cost of the plan the student actually needs, not a flat monthly rate. That is why the learning-gap assessment comes first: it shows how many topics need work and in what order, so the plan, and its cost, can be set realistically.",
      "Remedial One publishes its fees: tuition is charged per hour of one-to-one teaching, at a rate set by the student's class, and the fee table below shows the current Plan A and Plan A+ rates. The assessment and the counselling call are free, and there is no commitment to start.",
    ],
  },
  steps: [
    { title: "Tell us the need", description: "Class, board, subject and what's going wrong, through the form or WhatsApp." },
    { title: "Free learning-gap assessment", description: "A topic-level check of the current class and the earlier topics it depends on." },
    { title: "Matched mentor", description: "A mentor chosen for the subject, the board and the student's gaps." },
    { title: "1-to-1 sessions", description: "Live sessions that work through the gaps in the order they build on each other." },
    { title: "Progress by topic", description: "Chapter and topic-level tracking, with re-assessment to confirm gaps have closed." },
  ] satisfies Step[],
  formats: {
    title: "1-to-1 online tuition vs group online classes vs home tuition",
    columns: ["1-to-1 online tuition", "Group online classes", "Home tuition"],
    rows: [
      { label: "Who sets the pace", cells: ["The student", "The batch", "The student"] },
      { label: "Choice of tutor", cells: ["Matched by subject and board, not location", "Set by the class schedule", "Limited to tutors who can travel to you"] },
      { label: "Fixing earlier-class gaps", cells: ["Built in, starting from an assessment", "Rarely possible in a batch", "Depends on the tutor"] },
      { label: "Travel", cells: ["None", "None", "The tutor travels to you"] },
      { label: "Attention per session", cells: ["Entirely on one student", "Shared across the batch", "Entirely on one student"] },
    ],
    caption: "General differences between formats. Individual providers vary.",
  },
  choose: {
    heading: "How to choose online tuition",
    paragraphs: [
      "Start with what the student actually needs. A student who is broadly on track but wants homework support needs something different from a student who is falling behind, and both differ from one preparing for a competitive exam. The most useful first step is an honest assessment of where the gaps are, by topic rather than by overall mark.",
      "Then check the format. If the need is closing specific gaps, 1-to-1 teaching matters, because a batch can't go back to a Class 7 topic for one student. Check that the tutor works from your child's actual board and textbook, whether CBSE, ICSE, IGCSE, IB or a State board, and that progress is reported by topic, not just as attendance.",
      "Finally, look for continuity. A student who stays with one mentor builds a working relationship, and the mentor builds a picture of how that student learns, which no one-off class can match.",
    ],
  },
  faqs: [
    { question: "Which is the best online tuition in India?", answer: "The best online tuition is the one that fits the student. Look for four things: teaching that starts from an assessment of the student's actual gaps, 1-to-1 attention rather than a large batch, a tutor who works from the student's own board and textbook, and progress reported by topic. Remedial One is built around all four, and the first assessment is free so you can judge the fit yourself." },
    { question: "How much does online tuition cost in India?", answer: "It depends on the class, subject, sessions per week and the goal. Senior classes and IB or IGCSE subjects usually cost more than middle-school subjects. At Remedial One tuition is charged per hour by class: Classes 3–5 {fee:4}; Classes 6–8 {fee:7}; Classes 9–10 {fee:9}; Classes 11–12 {fee:11}." },
    { question: "What is the difference between online tuition and online coaching?", answer: "Online coaching usually means batch classes that follow a fixed course, often for competitive exams. Online tuition usually means support with the school syllabus, and 1-to-1 online tuition adapts to one student's gaps, pace and board." },
    { question: "How many online tuition sessions a week does a student need?", answer: "It depends on how many gaps there are and how close the exams are. A common starting point is two or three sessions a week for the subject that needs most work, adjusted after re-assessment as gaps close." },
    { question: "Can online tuition help with Class 10 and Class 12 board exams?", answer: "Yes. For board years, sessions combine closing concept gaps with board-style practice and answer writing for the student's board, whether CBSE, ICSE/ISC, or a State board." },
    { question: "Is there online tuition near me?", answer: "Online tuition doesn't depend on location, so it works wherever you live, with a tutor matched to your child's subject and board. We also have pages for students in Delhi, Mumbai, Bengaluru, Hyderabad, Chennai, Kolkata, Pune and Ahmedabad with local board and exam details." },
    { question: "From which class should a child start online tuition?", answer: "There is no fixed age. Starting early, when a gap is still one topic and not a whole year, makes the biggest difference. Online tuition here starts from Class 5." },
    { question: "Is online tuition as effective as in-person tuition?", answer: "For most school subjects, what matters most is whether teaching is targeted to the student's gaps and whether the student gets full attention. 1-to-1 online tuition offers both, without travel. Some students prefer in-person teaching, and that's a valid choice." },
    { question: "What does a student need for online tuition?", answer: "A laptop or tablet, a stable internet connection, a quiet space, and headphones if possible. A notebook and the school textbook should be at hand. Sessions run in a dedicated online learning room." },
  ] satisfies Faq[],
  keywords: ["online tuition", "online tuition classes", "1 to 1 online tuition", "online tutor", "online home tuition", "personal online tutor"],
};
