import type { DepthContent } from "@/lib/content/depth/types";
import { CURRICULUM_INDEX_URL } from "@/lib/content/curriculum";

// Deep content for /online-tuition/{cbse,icse,igcse,ib,state-board}.
// Board facts are structural, stable public facts, each with its official
// source. We don't publish other boards' unit marks: they're set per subject and
// per year in documents we haven't verified line by line.

export const BOARD_COMPARISON = {
  title: "How the main school boards compare",
  columns: ["CBSE", "ICSE / ISC", "Cambridge IGCSE", "IB"],
  rows: [
    { label: "Run by", cells: ["Central Board of Secondary Education", "Council for the Indian School Certificate Examinations (CISCE)", "Cambridge International Education", "International Baccalaureate Organization"] },
    { label: "Class 10 exam", cells: ["CBSE Class 10 board exam", "ICSE", "IGCSE (usually taken at 16)", "MYP (ages 11–16), with optional eAssessment"] },
    { label: "Class 12 exam", cells: ["CBSE Class 12 board exam", "ISC", "Cambridge International AS & A Level", "IB Diploma Programme (DP)"] },
    { label: "Textbooks", cells: ["NCERT", "Publisher textbooks prescribed by schools", "Cambridge-endorsed resources", "No set textbooks; school-designed courses"] },
    { label: "Grading", cells: ["Marks", "Marks", "Grades A*–G (9–1 in some syllabuses)", "Each subject graded 1–7"] },
  ],
  caption: "A summary for orientation. Each board's own website is the authority for its rules.",
};

export const boardDepth: Record<string, DepthContent> = {
  cbse: {
    answer: {
      question: "What does CBSE online tuition need to cover?",
      answer:
        "CBSE online tuition needs to follow the NCERT textbooks and the current CBSE curriculum, which for 2026-27 includes a redesigned Class 9. It should also prepare students for the competency-based questions CBSE papers now include: case studies, source passages and assertion-reason. One-to-one tuition can target exactly the CBSE units where a student is losing marks.",
    },
    charts: [["maths", 10], ["science", 10]],
    syllabus: {
      heading: "The CBSE syllabus and how papers are weighted",
      intro:
        "CBSE publishes a curriculum document for every subject each year, with the unit-wise marks for the theory paper. Class 10 papers are 80 marks of theory plus 20 marks of internal assessment. Class 12 science papers are 70 plus 30 practicals. The charts show two of the most-searched Class 10 papers.",
      areas: [
        { heading: "What's new for 2026-27", items: ["Class 9 Mathematics and Science redesigned, with new chapters and unit groupings", "Optional Mathematics at Advanced Level and Science at Advanced Level courses for Class 9", "Class 10 Mathematics still offered as Standard (041) or Basic (241)"] },
      ],
    },
    gaps: {
      heading: "Where CBSE students typically lose marks",
      intro: "These patterns come from how CBSE papers are structured.",
      items: [
        { title: "Competency-based questions", detail: "Case-based and source-based questions that apply a concept to an unfamiliar situation, rather than recall a textbook line." },
        { title: "Step marks in maths", detail: "Correct final answers with missing working, which CBSE marking schemes award marks for step by step." },
        { title: "NCERT in-text and exemplar depth", detail: "Students who skip in-text questions and examples miss the exact reasoning many board questions are built from." },
        { title: "Diagrams and labelling", detail: "Science diagrams that miss the specific labels the marking scheme expects." },
        { title: "Internal assessment", detail: "Portfolio, practical and periodic-test marks are 20 marks in most Class 10 papers, and easy to underrate." },
        { title: "Time management", detail: "Spending too long on early sections and rushing the long-answer and case-based questions at the end." },
      ],
    },
    approach: {
      heading: "How CBSE tuition is aligned",
      intro: "Every session is tied to the NCERT chapter and the CBSE marking scheme.",
      steps: [
        { title: "Curriculum-mapped assessment", description: "Questions mapped to CBSE units, so gaps show by unit and chapter." },
        { title: "NCERT first", description: "Concepts taught from the NCERT text the paper is set from." },
        { title: "Competency practice", description: "Case-based, source-based and assertion-reason questions every week." },
        { title: "Marking-scheme feedback", description: "Answers checked the way CBSE examiners award marks." },
      ],
    },
    examFacts: {
      heading: "CBSE facts at a glance",
      facts: [
        { label: "Board", value: "Central Board of Secondary Education, a national board under the Government of India" },
        { label: "Textbooks", value: "NCERT" },
        { label: "Class 10 papers", value: "80 theory + 20 internal assessment in Mathematics, Science, English and Social Science" },
        { label: "Class 12 science papers", value: "70 theory + 30 practicals in Physics, Chemistry and Biology. Maths is 80 + 20" },
        { label: "Current curriculum", value: "2026-27, published on cbseacademic.nic.in" },
      ],
      sourceUrl: CURRICULUM_INDEX_URL,
      sourceLabel: "CBSE Curriculum 2026-27",
    },
    comparison: BOARD_COMPARISON,
    guide: {
      heading: "Choosing a CBSE tutor",
      paragraphs: [
        "Check that the tutor works from the current CBSE curriculum, not last year's. The 2026-27 changes to Class 9 mean older notes and guides no longer match. Ask how they practise competency-based questions, because CBSE papers include more of them than many students expect.",
        "Ask too how progress is tracked. Unit-by-unit tracking against the CBSE weightage tells you far more than an overall test score, because it shows whether the weak areas are inside high-mark units.",
      ],
    },
    faqs: [
      { question: "Does CBSE tuition follow the latest syllabus?", answer: "Yes. Sessions follow the current CBSE curriculum for 2026-27, including the redesigned Class 9 Maths and Science." },
      { question: "Is NCERT enough for CBSE board exams?", answer: "NCERT is the base CBSE papers are set from, and mastering it, including in-text questions and examples, is essential. Practice with competency-based and sample-paper questions builds the application skills papers also test." },
      { question: "Which CBSE classes are covered?", answer: "Classes 5 to 12, across Maths, Science, Physics, Chemistry, Biology, English, Social Science and Computer Science." },
    ],
    keywords: {
      secondary: ["cbse tutor online", "cbse tuition classes", "cbse home tuition online", "cbse class 10 tuition", "cbse class 12 tuition"],
      related: [
        { label: "Class 10 online tuition", href: "/online-tuition/class-10" },
        { label: "Class 12 online tuition", href: "/online-tuition/class-12" },
        { label: "ICSE online tuition", href: "/online-tuition/icse" },
        { label: "State board online tuition", href: "/online-tuition/state-board" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
      ],
    },
  },

  icse: {
    answer: {
      question: "How is ICSE tuition different from CBSE tuition?",
      answer:
        "ICSE (Class 10) and ISC (Class 12) are run by CISCE, and they emphasise depth, detail and English, with longer answers and a broad subject spread. ICSE tuition puts more weight on precise, well-structured written answers and on English language and literature, and follows the textbooks the student's school prescribes rather than NCERT.",
    },
    syllabus: {
      heading: "How the ICSE and ISC system is structured",
      intro:
        "CISCE publishes regulations and syllabuses each year for the ICSE (Class 10) and ISC (Class 12) examinations. ICSE subjects are grouped, and most combine an external written paper with internal assessment.",
      areas: [
        { heading: "ICSE (Class 10) subject groups", items: ["Group I (compulsory): English, a second language, and History, Civics and Geography", "Group II: usually Mathematics and Science (Physics, Chemistry, Biology), or other choices such as Economics or a modern language", "Group III: one subject such as Computer Applications, Economic Applications or Art"] },
        { heading: "ISC (Class 12)", items: ["English is compulsory", "Students choose further subjects across science, commerce and humanities", "Practical and project work counts in many subjects"] },
      ],
    },
    gaps: {
      heading: "Where ICSE students commonly struggle",
      intro: "ICSE's breadth and detail create their own pressure points.",
      items: [
        { title: "Length and precision of answers", detail: "ICSE answers reward precise, complete points. Short CBSE-style answers often lose marks." },
        { title: "English language paper", detail: "Composition, letter writing and comprehension are demanding, and English is compulsory in both ICSE and ISC." },
        { title: "History, Civics and Geography volume", detail: "A large, detailed syllabus combined in Group I, plus map work in geography." },
        { title: "Three separate sciences", detail: "Physics, Chemistry and Biology are taught as separate papers earlier than in CBSE." },
        { title: "Mathematics breadth", detail: "ICSE Class 10 Maths covers a wide range of topics, and some are taught differently from NCERT." },
        { title: "Project work", detail: "Internal assessment and projects that need planning across the year." },
      ],
    },
    approach: {
      heading: "How ICSE tuition is planned",
      intro: "Matched to the student's prescribed books and CISCE's written-answer style.",
      steps: [
        { title: "Book-matched assessment", description: "Assess against the school's prescribed ICSE or ISC textbooks and syllabus." },
        { title: "Depth over speed", description: "Teach each concept to the depth ICSE questions expect." },
        { title: "Answer-writing practice", description: "Structured, complete answers checked against the marking style." },
        { title: "Project and internal work", description: "Plan and pace internal assessment and project work." },
      ],
    },
    examFacts: {
      heading: "ICSE / ISC facts at a glance",
      facts: [
        { label: "Board", value: "Council for the Indian School Certificate Examinations (CISCE), New Delhi" },
        { label: "Class 10 exam", value: "Indian Certificate of Secondary Education (ICSE)" },
        { label: "Class 12 exam", value: "Indian School Certificate (ISC)" },
        { label: "Assessment", value: "Most subjects combine an external written paper with internal assessment or project work; the split varies by subject group" },
      ],
      sourceUrl: "https://cisce.org/",
      sourceLabel: "CISCE (cisce.org)",
    },
    comparison: BOARD_COMPARISON,
    guide: {
      heading: "Finding the right ICSE tutor",
      paragraphs: [
        "Ask whether the tutor has taught ICSE specifically. Many tutors are CBSE-trained, and ICSE's answer style, broader English requirements and separate sciences need a different approach. Check that sessions follow your child's prescribed textbooks, because ICSE schools use different publishers.",
        "If your child is moving between ICSE and CBSE, for example from ICSE in Class 10 to CBSE in Class 11, a bridge assessment is useful. Some topics are covered at different points in each system, and the gaps are predictable once mapped.",
      ],
    },
    faqs: [
      { question: "Is ICSE tuition available for Classes 5 to 8?", answer: "Yes. Sessions follow the school's prescribed ICSE-stream textbooks for each subject." },
      { question: "Do you cover ISC (Class 12)?", answer: "Yes. ISC subjects are covered one-to-one, including English, sciences, Mathematics and Computer Science, with attention to practical and project components." },
      { question: "Can tuition help a student switching from ICSE to CBSE?", answer: "Yes. A bridge assessment maps the topics covered differently in each system, and sessions close those specific gaps." },
    ],
    keywords: {
      secondary: ["icse tutor online", "icse tuition classes", "isc tuition online", "icse class 10 tuition", "icse maths tuition"],
      related: [
        { label: "CBSE online tuition", href: "/online-tuition/cbse" },
        { label: "IGCSE online tuition", href: "/online-tuition/igcse" },
        { label: "Online English tuition", href: "/online-tuition/english" },
        { label: "Class 10 online tuition", href: "/online-tuition/class-10" },
        { label: "Online physics tuition", href: "/online-tuition/physics" },
      ],
    },
  },

  igcse: {
    answer: {
      question: "What does IGCSE tuition focus on?",
      answer:
        "IGCSE tuition focuses on the Cambridge syllabus for each subject and on answering the way Cambridge mark schemes reward: precise command words, structured responses and working shown. Many IGCSE subjects are offered at Core or Extended tier, and the right preparation differs. One-to-one tuition aligns sessions with the student's syllabus code, tier and exam series.",
    },
    syllabus: {
      heading: "How Cambridge IGCSE is structured",
      intro:
        "Cambridge IGCSE is an international qualification usually taken at around age 16, the equivalent stage to Class 10. Each subject has its own syllabus code, assessment components and grading. Schools in India can enter students in the March series, which Cambridge offers only in India, as well as the June and November series.",
      areas: [
        { heading: "Key features", items: ["Each subject has a syllabus code, for example Mathematics 0580", "Many subjects offer Core and Extended tiers, with different papers and grade ranges", "Grades A* to G, with some syllabuses graded 9 to 1", "Command words such as 'describe', 'explain' and 'evaluate' define what an answer must do"] },
        { heading: "After IGCSE", items: ["Cambridge International AS and A Level", "IB Diploma Programme", "Indian boards for Classes 11 and 12, with a bridge for syllabus differences"] },
      ],
    },
    gaps: {
      heading: "Where IGCSE students commonly lose marks",
      intro: "IGCSE marks depend heavily on answer technique as well as knowledge.",
      items: [
        { title: "Command words", detail: "Writing 'describe' answers for 'explain' questions, or the other way round, loses marks even when the content is right." },
        { title: "Tier decisions", detail: "Core and Extended papers have different content and grade ceilings, and preparing for the wrong tier wastes time." },
        { title: "Working shown", detail: "Method marks in Mathematics and sciences need working laid out clearly." },
        { title: "Practical and alternative-to-practical papers", detail: "Science papers that test experimental skills, data handling and planning." },
        { title: "Extended writing", detail: "English and humanities papers need structured, evidence-based extended answers." },
        { title: "Past-paper familiarity", detail: "Not knowing how questions are typically phrased in a subject's papers." },
      ],
    },
    approach: {
      heading: "How IGCSE tuition is run",
      intro: "Syllabus-code-specific, mark-scheme-driven, and planned to the exam series.",
      steps: [
        { title: "Syllabus and tier check", description: "Confirm the syllabus code, tier and exam series first." },
        { title: "Content gaps", description: "Assess and close gaps against that syllabus's content." },
        { title: "Command-word training", description: "Practise what each command word requires." },
        { title: "Past-paper practice", description: "Work through questions in the style of the subject's papers, with mark-scheme feedback." },
      ],
    },
    examFacts: {
      heading: "Cambridge IGCSE facts at a glance",
      facts: [
        { label: "Awarding body", value: "Cambridge International Education (part of Cambridge University Press & Assessment)" },
        { label: "Typical age", value: "Around 16, equivalent to Class 10" },
        { label: "Grading", value: "A* to G, with 9 to 1 for some syllabuses" },
        { label: "Exam series", value: "June and November worldwide, plus a March series available only in India" },
      ],
      sourceUrl: "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-igcse/",
      sourceLabel: "Cambridge International: Cambridge IGCSE",
    },
    comparison: BOARD_COMPARISON,
    guide: {
      heading: "Getting IGCSE tuition right",
      paragraphs: [
        "The most useful first question for an IGCSE tutor is: which syllabus code and tier? Mathematics, the sciences and English each come in more than one form, and preparation differs. A tutor who asks for your child's syllabus code before teaching is a good sign.",
        "IGCSE rewards technique. Students who know the content but haven't practised command words and mark-scheme style often under-perform. Regular past-paper-style practice with honest feedback is the most effective use of tuition time in the final year.",
      ],
    },
    faqs: [
      { question: "Which IGCSE subjects are covered?", answer: "Core subjects including Mathematics, the sciences, English, Computer Science and humanities, following the student's own syllabus code and tier." },
      { question: "Can tuition help decide between Core and Extended?", answer: "A mentor can assess the student's current level and explain what each tier involves. The decision is made with the school, which enters the student." },
      { question: "Does IGCSE tuition help with moving to an Indian board for Class 11?", answer: "Yes. A bridge assessment maps the IGCSE topics against the Class 11 syllabus and closes the specific differences." },
    ],
    keywords: {
      secondary: ["igcse tutor online", "igcse maths tuition", "cambridge igcse tuition", "igcse science tuition", "igcse tuition india"],
      related: [
        { label: "IB online tuition", href: "/online-tuition/ib" },
        { label: "ICSE online tuition", href: "/online-tuition/icse" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online physics tuition", href: "/online-tuition/physics" },
        { label: "Online English tuition", href: "/online-tuition/english" },
      ],
    },
  },

  ib: {
    answer: {
      question: "What does IB tuition help with?",
      answer:
        "IB tuition helps with the IB's inquiry-led, criterion-assessed style: understanding concepts deeply, applying them to unfamiliar problems, and producing internal assessments and the Extended Essay to the published criteria. In the Diploma Programme each subject is graded 1 to 7, so tuition usually targets the specific subjects, at Higher or Standard Level, where a student's grade is weakest.",
    },
    syllabus: {
      heading: "How the IB programmes are structured",
      intro:
        "The IB runs four programmes. For school-age tuition the two that matter most are the Middle Years Programme (MYP, ages 11–16) and the Diploma Programme (DP, ages 16–19). The Diploma has six subject groups plus a core.",
      areas: [
        { heading: "Diploma Programme (DP)", items: ["Six subjects, usually three at Higher Level and three at Standard Level", "Each subject graded 1 to 7", "Core: Theory of Knowledge, the Extended Essay, and Creativity, Activity, Service", "Up to 3 additional points from Theory of Knowledge and the Extended Essay, for a maximum of 45"] },
        { heading: "Middle Years Programme (MYP)", items: ["Eight subject groups, assessed against published criteria", "Interdisciplinary learning and a personal project", "Leads into the DP or other pre-university courses"] },
      ],
    },
    ladder: {
      title: "How IB Diploma points add up",
      caption: "Six subjects at up to 7 points each, plus up to 3 core points, gives the maximum of 45.",
      rungs: ["Six subjects × up to 7 points = 42", "Theory of Knowledge + Extended Essay = up to 3", "Maximum Diploma score = 45"],
    },
    gaps: {
      heading: "Where IB students commonly need support",
      intro: "IB difficulty is often about the assessment style rather than content alone.",
      items: [
        { title: "Criterion-based writing", detail: "Writing to the assessment criteria rather than to a general sense of a good answer." },
        { title: "Internal assessments", detail: "Planning, investigation and analysis for IAs, which count toward the final subject grade." },
        { title: "HL Mathematics and sciences", detail: "Higher Level content in maths and sciences is demanding and moves quickly." },
        { title: "Extended Essay", detail: "Choosing a research question, structuring a 4,000-word essay and managing time across the year." },
        { title: "Theory of Knowledge", detail: "The exhibition and essay ask for a kind of reasoning many students haven't practised." },
        { title: "Transfer from other boards", detail: "Students joining from CBSE or ICSE meet a very different assessment style." },
      ],
    },
    approach: {
      heading: "How IB tuition is organised",
      intro: "Subject content and IB assessment skills, together.",
      steps: [
        { title: "Subject and level map", description: "Confirm subjects, HL or SL, and where grades are weakest." },
        { title: "Concept depth", description: "Teach concepts with the application and analysis the IB expects." },
        { title: "Criteria-led feedback", description: "Review practice work against the published assessment criteria." },
        { title: "IA and EE planning", description: "Guide timelines, structure and research skills. The work itself remains the student's own." },
      ],
    },
    examFacts: {
      heading: "IB Diploma facts at a glance",
      facts: [
        { label: "Organisation", value: "International Baccalaureate Organization (IBO)" },
        { label: "Programmes", value: "PYP (ages 3–12), MYP (11–16), DP (16–19), CP (16–19)" },
        { label: "Diploma grading", value: "Six subjects graded 1–7, plus up to 3 core points. Maximum 45" },
        { label: "Diploma core", value: "Theory of Knowledge, Extended Essay, Creativity, Activity, Service" },
      ],
      sourceUrl: "https://www.ibo.org/programmes/diploma-programme/",
      sourceLabel: "International Baccalaureate: Diploma Programme",
    },
    comparison: BOARD_COMPARISON,
    guide: {
      heading: "Academic integrity and IB tuition",
      paragraphs: [
        "The IB has strict academic-integrity rules: internal assessments, the Extended Essay and TOK work must be the student's own. Good IB tuition respects that. It teaches the skills and gives feedback on understanding and approach, but never writes or rewrites assessed work. Ask any IB tutor how they handle this. A clear answer is a good sign.",
        "Students joining the IB from CBSE or ICSE often find the shift in assessment style harder than the content. A few sessions focused on criterion-based writing in the first term can make a large difference to how the rest of the programme goes.",
      ],
    },
    faqs: [
      { question: "Do you support both IB MYP and the Diploma Programme?", answer: "Yes. Sessions cover MYP subjects and Diploma subjects at Higher and Standard Level, aligned with the student's own courses." },
      { question: "Can a tutor help with the Extended Essay?", answer: "A mentor can guide research-question choice, structure, research skills and time planning, and give feedback on approach. The essay itself must be the student's own work, as IB rules require." },
      { question: "Is IB Maths AA or AI covered?", answer: "Both Mathematics: Analysis and Approaches and Mathematics: Applications and Interpretation, at Higher and Standard Level." },
    ],
    keywords: {
      secondary: ["ib tutor online", "ib maths tuition", "ib diploma tuition", "ib myp tuition", "ib physics tutor"],
      related: [
        { label: "IGCSE online tuition", href: "/online-tuition/igcse" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online physics tuition", href: "/online-tuition/physics" },
        { label: "Online chemistry tuition", href: "/online-tuition/chemistry" },
        { label: "Online English tuition", href: "/online-tuition/english" },
      ],
    },
  },

  "state-board": {
    answer: {
      question: "Does online tuition work for state board students?",
      answer:
        "Yes. State board online tuition follows the student's own state textbooks, exam pattern and, where needed, language of instruction. Each state runs its own board with its own Class 10 and Class 12 examinations, such as SSLC, SSC, Madhyamik or HSC. One-to-one tuition matches the sessions to that state's syllabus instead of a generic national one.",
    },
    syllabus: {
      heading: "How state boards are organised",
      intro:
        "Every Indian state has its own school board, or boards, that sets the syllabus, prescribes textbooks and conducts the Class 10 and Class 12 examinations. Exam names differ from state to state, and in some states Classes 11 and 12 are run by a separate board, as with Pre-University (PUC) in Karnataka or Intermediate in Telangana.",
      areas: [
        { heading: "Classes 5–10 on a state board", items: ["Mathematics, Science and Social Science from the state's own textbooks", "English and the state's regional language, often both compulsory", "Medium of instruction in the regional language or English, depending on the school"] },
        { heading: "Classes 11–12 subject groups, by state", items: ["Karnataka PUC: combinations such as PCMB or PCMC", "Telangana Intermediate: MPC (Maths, Physics, Chemistry) or BiPC (Biology, Physics, Chemistry)", "Gujarat HSC Science: Group A (with Maths) or Group B (with Biology)", "Maharashtra HSC and others: Science, Commerce and Arts streams"] },
      ],
    },
    comparison: {
      title: "Examples of state boards and their exams",
      columns: ["Board", "Class 10 exam", "Class 12 exam"],
      rows: [
        { label: "Maharashtra", cells: ["Maharashtra State Board of Secondary and Higher Secondary Education (MSBSHSE)", "SSC", "HSC"] },
        { label: "Karnataka", cells: ["Karnataka School Examination and Assessment Board (KSEAB)", "SSLC", "II PUC"] },
        { label: "Tamil Nadu", cells: ["Tamil Nadu State Board (Directorate of Government Examinations)", "SSLC", "Higher Secondary (HSE, +2)"] },
        { label: "Telangana", cells: ["Board of Secondary Education, Telangana / Board of Intermediate Education", "SSC", "Intermediate (second year)"] },
        { label: "West Bengal", cells: ["WBBSE / WBCHSE", "Madhyamik Pariksha", "Higher Secondary (Uchcha Madhyamik)"] },
        { label: "Gujarat", cells: ["Gujarat Secondary and Higher Secondary Education Board (GSEB)", "SSC", "HSC"] },
      ],
      caption: "Examples only. Each state board's own website is the authority for its syllabus and exam rules.",
    },
    gaps: {
      heading: "Common gaps for state board students",
      intro: "State board students face some specific pressure points.",
      items: [
        { title: "Language of instruction", detail: "Students studying in a regional language may need key terms in both that language and English, especially before college." },
        { title: "Moving to CBSE or ICSE", detail: "Switching boards, often for Class 11, exposes topics covered differently or later." },
        { title: "Entrance exams built on NCERT", detail: "JEE and NEET are based on the NCERT syllabus, and some state syllabi cover topics differently." },
        { title: "Textbook-specific exam patterns", detail: "Board papers often follow the state textbook closely, so missed in-text content costs marks." },
        { title: "Maths and science foundations", detail: "The same foundation gaps that affect every board, such as fractions, algebra and the mole concept." },
        { title: "State entrance exams", detail: "State engineering and medical entrance tests (for example MHT CET or KCET) need practice beyond the board paper." },
      ],
    },
    examFacts: {
      heading: "State board exam names at a glance",
      facts: [
        { label: "Class 10 exam is called", value: "SSC (e.g. Maharashtra, Telangana, Gujarat), SSLC (e.g. Karnataka, Tamil Nadu), Madhyamik (West Bengal)" },
        { label: "Class 12 exam is called", value: "HSC (Maharashtra, Gujarat), II PUC (Karnataka), Intermediate (Telangana), Higher Secondary (Tamil Nadu, West Bengal)" },
        { label: "Who sets the syllabus", value: "Each state's own board, with its own textbooks" },
        { label: "National entrance exams", value: "JEE Main and NEET-UG are set nationally, based on the NCERT syllabus" },
      ],
      caption: "Examples only. Each state board's own website is the authority for its rules.",
    },
    approach: {
      heading: "How state board tuition is matched",
      intro: "The state's syllabus, textbooks and exam pattern come first.",
      steps: [
        { title: "Identify the board and textbook", description: "Confirm the state, board, class, medium and textbook edition." },
        { title: "Syllabus-matched assessment", description: "Assess against that state's syllabus." },
        { title: "Bilingual support where needed", description: "Explain key terms in English alongside the language of instruction where helpful." },
        { title: "Board and entrance practice", description: "Practise the state board pattern, and NCERT-based entrance questions if the student is preparing for JEE or NEET." },
      ],
    },
    guide: {
      heading: "Choosing a tutor for a state board",
      paragraphs: [
        "Check that the tutor will work from your child's own state textbook, not a CBSE book with similar chapter names. State board papers often follow the textbook closely, and differences in order, examples and depth matter. If your child studies in a regional language, ask whether the tutor can support key terms in both languages.",
        "If your child plans to take JEE or NEET, ask how the tutor will cover topics the state syllabus treats differently from NCERT. Those gaps are predictable and are best closed during Class 11, not in the final months before the entrance exam.",
      ],
    },
    faqs: [
      { question: "Which state boards are supported?", answer: "Sessions follow any Indian state board's syllabus. We confirm the board, class, medium and textbook during the assessment." },
      { question: "Can sessions be bilingual?", answer: "Where helpful, mentors can explain key terms in English alongside the student's language of instruction. Availability depends on the language, and we confirm it during counselling." },
      { question: "Does state board tuition help with JEE or NEET?", answer: "Yes. Sessions can bridge the state syllabus to the NCERT-based content JEE and NEET draw on, alongside board preparation." },
    ],
    keywords: {
      secondary: ["state board tutor online", "state board tuition classes", "ssc tuition online", "sslc tuition online", "hsc tuition online"],
      related: [
        { label: "CBSE online tuition", href: "/online-tuition/cbse" },
        { label: "Online tuition in Mumbai", href: "/online-tuition/mumbai" },
        { label: "Online tuition in Bengaluru", href: "/online-tuition/bengaluru" },
        { label: "Online tuition in Chennai", href: "/online-tuition/chennai" },
        { label: "Online tuition in Kolkata", href: "/online-tuition/kolkata" },
      ],
    },
  },
};
