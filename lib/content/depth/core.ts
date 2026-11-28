import type { Faq, Step } from "@/lib/content/depth/types";

// Deep content for the /online-tuition hub. Hub pages answer the broad
// question and route to the specific class, subject, board and city pages.

export const coreDepth = {
  answer: {
    question: "What is online tuition, and how is 1-to-1 online tuition different?",
    answer:
      "Online tuition is live teaching over video, outside school hours, for a specific class and subject. It comes in two main forms: group online classes, where one teacher teaches a batch, and 1-to-1 online tuition, where a tutor teaches one student. In 1-to-1 tuition the pace, examples and plan follow that student, which is what makes it suitable for fixing specific learning gaps.",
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
    { question: "Is online tuition as effective as in-person tuition?", answer: "For most school subjects, what matters most is whether teaching is targeted to the student's gaps and whether the student gets full attention. 1-to-1 online tuition offers both, without travel. Some students prefer in-person teaching, and that's a valid choice." },
    { question: "What does a student need for online tuition?", answer: "A laptop or tablet, a stable internet connection, a quiet space, and headphones if possible. A notebook and the school textbook should be at hand. Sessions run in a dedicated online learning room." },
  ] satisfies Faq[],
  keywords: ["online tuition", "online tuition classes", "1 to 1 online tuition", "online tutor", "online home tuition", "personal online tutor"],
};
