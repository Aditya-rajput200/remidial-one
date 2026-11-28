import type { Fact, Faq, GapItem, RelatedLink } from "@/lib/content/depth/types";

// Genuine local education facts for each /online-tuition/{city} page: the
// state board and its exam names, how Classes 11–12 are organised locally, the
// compulsory regional-language rule, and the state's entrance exams. This is
// what makes a city page different from a city-name swap (see the quality gate's
// "local-facts" requirement in lib/seo/quality.ts).
//
// Only stable, public, verifiable facts belong here: no fees, no student
// counts, no commute times, no claims about local mentors.

export type CityDepth = {
  state: string;
  answer: { question: string; answer: string };
  facts: Fact[];
  /** Class 10 → Class 12 → entrance path, foundation-first. */
  examPath: string[];
  localGaps: { heading: string; intro: string; items: GapItem[] };
  guide: { heading: string; paragraphs: string[] };
  faqs: Faq[];
  keywords: { secondary: string[]; related: RelatedLink[] };
  sources: { label: string; url: string }[];
};

const CBSE_LINK: RelatedLink = { label: "CBSE online tuition", href: "/online-tuition/cbse" };
const STATE_LINK: RelatedLink = { label: "State board online tuition", href: "/online-tuition/state-board" };
const ICSE_LINK: RelatedLink = { label: "ICSE online tuition", href: "/online-tuition/icse" };
const IB_LINK: RelatedLink = { label: "IB online tuition", href: "/online-tuition/ib" };
const IGCSE_LINK: RelatedLink = { label: "IGCSE online tuition", href: "/online-tuition/igcse" };
const C10: RelatedLink = { label: "Class 10 online tuition", href: "/online-tuition/class-10" };
const C12: RelatedLink = { label: "Class 12 online tuition", href: "/online-tuition/class-12" };

export const cityDepth: Record<string, CityDepth> = {
  delhi: {
    state: "Delhi (National Capital Territory)",
    answer: {
      question: "Which board do most Delhi students study under?",
      answer:
        "Delhi has no separate state board for the Class 10 and Class 12 examinations. Government schools under Delhi's Directorate of Education and most private schools are affiliated to CBSE, which has its headquarters in Delhi. Most Delhi students therefore follow the CBSE curriculum and NCERT textbooks, alongside ICSE, IB and IGCSE schools across the NCR.",
    },
    facts: [
      { label: "Main board", value: "CBSE (Central Board of Secondary Education), headquartered in Delhi" },
      { label: "Government schools", value: "Run by the Directorate of Education, GNCT of Delhi, and affiliated to CBSE" },
      { label: "Class 10 / 12 exams", value: "CBSE Class 10 and Class 12 board examinations" },
      { label: "Other boards in the NCR", value: "ICSE/ISC, IB and Cambridge IGCSE schools, especially in Gurugram and Noida" },
      { label: "Delhi University admissions", value: "Undergraduate admission is through CUET-UG" },
    ],
    examPath: ["CBSE Class 10 board exam", "CBSE Class 12 board exam", "JEE Main / NEET-UG / CUET-UG"],
    localGaps: {
      heading: "What Delhi NCR students most often need",
      intro: "Because most Delhi students are on CBSE, tuition tends to centre on the CBSE paper pattern.",
      items: [
        { title: "Competency-based CBSE questions", detail: "Case-based and source-based questions that the current CBSE papers include." },
        { title: "Class 9 under the new 2026-27 syllabus", detail: "The redesigned Class 9 Maths and Science, where older guides no longer match." },
        { title: "CUET preparation alongside Class 12", detail: "Domain subjects for CUET-UG, which Delhi University uses for undergraduate admission." },
        { title: "Switching between CBSE and ICSE in the NCR", detail: "Families who move between Delhi, Noida and Gurugram sometimes change board too. ICSE answers expect more detail, while CBSE papers lean on NCERT wording and competency-based questions, so a short bridge plan helps." },
      ],
    },
    guide: {
      heading: "Online tuition for Delhi NCR families",
      paragraphs: [
        "Delhi NCR spans Delhi, Noida, Gurugram, Greater Noida and beyond, and a home tutor's reach is limited by distance. Online 1-to-1 tuition means the choice of mentor depends on the subject, board and the student's gaps, not on who can travel to your sector or colony.",
        "Because CBSE is the dominant board, sessions for Delhi students usually map to the CBSE unit weightage and the NCERT chapters. For students in ICSE, IB or IGCSE schools in Gurugram and Noida, sessions follow those boards instead.",
        "Delhi NCR also crosses state lines. Noida and Greater Noida are in Uttar Pradesh and Gurugram is in Haryana, and while most schools there are also CBSE- or ICSE-affiliated, state-board schools follow the Uttar Pradesh board (UPMSP) or the Board of School Education Haryana. Tell us your child's board during counselling and sessions follow it.",
      ],
    },
    faqs: [
      { question: "Does online tuition follow the NCERT books Delhi schools use?", answer: "Yes. For CBSE students, sessions are built on the NCERT chapter the school is teaching, using the current 2026-27 CBSE curriculum, so what is practised at home matches what is tested." },
      { question: "Do you cover students in Noida and Gurugram on the UP or Haryana board?", answer: "Yes. Most NCR schools are CBSE or ICSE, which we cover, and sessions can also follow the UP board (UPMSP) or the Haryana board (BSEH) syllabus for students in state-board schools." },
      { question: "Does Delhi have its own state board?", answer: "Delhi doesn't have a separate state board for Class 10 and Class 12 board exams. Its government schools and most private schools are affiliated to CBSE." },
      { question: "Can online tuition help with CUET for Delhi University?", answer: "Yes. Class 12 sessions can include CUET-UG domain-subject practice alongside board preparation, since DU uses CUET-UG for undergraduate admission." },
    ],
    keywords: {
      secondary: ["online tuition delhi", "home tuition delhi online", "online tutor delhi ncr", "cbse tuition delhi", "online tuition noida gurugram"],
      related: [CBSE_LINK, C10, C12, ICSE_LINK, IB_LINK],
    },
    sources: [
      { label: "Directorate of Education, GNCT of Delhi", url: "https://www.edudel.nic.in/" },
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
    ],
  },

  mumbai: {
    state: "Maharashtra",
    answer: {
      question: "Which boards do Mumbai students study under?",
      answer:
        "Mumbai students study under the Maharashtra State Board (MSBSHSE), which conducts the SSC exam in Class 10 and the HSC exam in Class 12, and under CBSE, ICSE, IB and Cambridge IGCSE. In Maharashtra, Classes 11 and 12 are commonly taught in junior colleges, and Marathi is a compulsory subject in schools across boards.",
    },
    facts: [
      { label: "State board", value: "Maharashtra State Board of Secondary and Higher Secondary Education (MSBSHSE)" },
      { label: "Class 10 exam", value: "SSC (Secondary School Certificate)" },
      { label: "Class 12 exam", value: "HSC (Higher Secondary Certificate)" },
      { label: "Classes 11–12", value: "Usually in junior colleges, with centralised FYJC online admission in the Mumbai region" },
      { label: "Regional language", value: "Marathi is compulsory in schools across boards under the Maharashtra Compulsory Teaching and Learning of Marathi Language Act, 2020" },
      { label: "State entrance exam", value: "MHT CET, for state engineering, pharmacy and agriculture admissions" },
    ],
    examPath: ["SSC (Class 10) or CBSE / ICSE Class 10", "HSC (Class 12) in a junior college", "MHT CET / JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Mumbai students most often need",
      intro: "Mumbai's mix of boards creates some specific needs.",
      items: [
        { title: "SSC to junior college transition", detail: "Moving from a school to a junior college for Classes 11 and 12, with a new syllabus and new teachers at once." },
        { title: "HSC alongside MHT CET or JEE", detail: "Board preparation and state or national entrance preparation in the same two years." },
        { title: "Board switches after Class 10", detail: "ICSE or CBSE students who move to the HSC stream, or the other way round, meet topics covered differently." },
        { title: "International-board students choosing an Indian board", detail: "Mumbai has many IB and IGCSE schools. Students who move to HSC or CBSE for Classes 11 and 12, often for Indian entrance exams, meet a different syllabus order and exam style that needs a planned bridge." },
      ],
    },
    guide: {
      heading: "Online tuition for Mumbai families",
      paragraphs: [
        "Mumbai's travel times make a fixed tuition-centre timetable hard to keep, especially for junior-college students juggling college hours and coaching. One-to-one online sessions can be scheduled around those commitments, and the choice of mentor isn't limited to who can reach your area.",
        "Because Mumbai has a large number of students on several boards, from SSC and HSC to CBSE, ICSE, IB and IGCSE, sessions start by confirming the board and textbook. An HSC student and an ICSE student in the same class need different plans.",
        "Maharashtra's state board runs schools in Marathi, English and other mediums. Students moving from Marathi-medium schooling to an English-medium junior college often find maths and science terminology the first hurdle, and sessions can explain key terms in both languages while the subject moves forward.",
      ],
    },
    faqs: [
      { question: "Can my child move from IGCSE or IB to HSC or CBSE for Class 11?", answer: "Many students do. A learning-gap assessment maps what the international syllabus covered against the Class 11 syllabus, and sessions close the specific differences so the student starts junior college on equal footing." },
      { question: "Is Marathi compulsory for CBSE and ICSE students in Mumbai?", answer: "Under the Maharashtra Compulsory Teaching and Learning of Marathi Language Act, 2020, Marathi is a compulsory subject in schools across boards in the state. How it is taught and assessed is set by each board and school." },
      { question: "Do you cover the Maharashtra State Board (SSC and HSC)?", answer: "Yes. Sessions follow MSBSHSE textbooks and exam patterns for SSC and HSC, as well as CBSE, ICSE, IB and IGCSE." },
      { question: "Can tuition help with MHT CET preparation?", answer: "Yes. Class 11 and 12 sessions in physics, chemistry, maths and biology can include MHT CET-style practice once board concepts are secure." },
    ],
    keywords: {
      secondary: ["online tuition mumbai", "home tuition mumbai online", "online tutor mumbai", "ssc hsc tuition mumbai", "icse tuition mumbai"],
      related: [STATE_LINK, ICSE_LINK, IB_LINK, IGCSE_LINK, C12],
    },
    sources: [
      { label: "MSBSHSE", url: "https://mahahsscboard.in/" },
      { label: "State CET Cell, Maharashtra", url: "https://cetcell.mahacet.org/" },
    ],
  },

  bengaluru: {
    state: "Karnataka",
    answer: {
      question: "How is school education organised in Bengaluru?",
      answer:
        "Bengaluru students on the Karnataka state board take the SSLC exam in Class 10 and then do the two-year Pre-University Course (I PUC and II PUC) for Classes 11 and 12. Both are examined by the Karnataka School Examination and Assessment Board (KSEAB). Many Bengaluru schools follow CBSE, ICSE, IB or IGCSE instead, and Kannada is a compulsory language in Karnataka schools.",
    },
    facts: [
      { label: "State board", value: "Karnataka School Examination and Assessment Board (KSEAB)" },
      { label: "Class 10 exam", value: "SSLC (Secondary School Leaving Certificate)" },
      { label: "Classes 11–12", value: "Pre-University Course: I PUC and II PUC, usually in PU colleges" },
      { label: "Regional language", value: "Kannada is compulsory under the Kannada Language Learning Act, 2015, including in CBSE and ICSE schools" },
      { label: "State entrance exam", value: "KCET (Karnataka Common Entrance Test), conducted by the Karnataka Examinations Authority" },
    ],
    examPath: ["SSLC (Class 10) or CBSE / ICSE Class 10", "II PUC (Class 12)", "KCET / JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Bengaluru students most often need",
      intro: "Bengaluru's PU system and board mix create specific needs.",
      items: [
        { title: "The SSLC to PUC jump", detail: "Moving into PU college for Class 11, with separate physics, chemistry, maths and biology papers." },
        { title: "II PUC with KCET or JEE", detail: "Preparing for the II PUC board exam and an entrance exam in the same year." },
        { title: "Kannada as a language subject", detail: "Students from other states may need language support for the compulsory Kannada paper." },
        { title: "Students arriving from other boards or states", detail: "Students joining Bengaluru schools from another state often change board and language requirements at the same time, which can hide content gaps behind adjustment problems. A topic-level assessment separates the two." },
      ],
    },
    guide: {
      heading: "Online tuition for Bengaluru families",
      paragraphs: [
        "Bengaluru has a large number of families who have moved from other states, and children often switch boards or join the PU system mid-way. A learning-gap assessment is especially useful here, because it maps what a student learnt on their previous board against what the new one expects.",
        "Cross-city travel in Bengaluru can make after-school tuition centres impractical. Online 1-to-1 sessions fit around school, PU college and coaching hours, with a mentor chosen for the board and subject rather than location.",
        "PU students in Bengaluru choose a subject combination, such as PCMB (Physics, Chemistry, Maths, Biology) or PCMC (with Computer Science), and that combination decides which entrance exams make sense. Sessions cover each subject in the student's combination, so one plan can span all four.",
      ],
    },
    faqs: [
      { question: "Do you cover CBSE and ICSE schools in Bengaluru as well as the state board?", answer: "Yes. Sessions follow CBSE, ICSE, IB and IGCSE syllabuses as well as the Karnataka SSLC and PUC syllabus, matched to the student's own school and textbooks." },
      { question: "What is the difference between PUC and Classes 11 and 12?", answer: "PUC (Pre-University Course) is Karnataka's name for Classes 11 and 12 on the state board: I PUC is Class 11 and II PUC is Class 12. The II PUC examination is the state's Class 12 board exam." },
      { question: "Do you cover Karnataka PUC (I PUC and II PUC)?", answer: "Yes. Sessions follow the Karnataka PUC syllabus for physics, chemistry, maths, biology and other subjects, and the SSLC syllabus for Class 10." },
      { question: "Can tuition help with KCET?", answer: "Yes. PUC sessions in physics, chemistry, maths and biology can include KCET-style practice once board concepts are secure." },
    ],
    keywords: {
      secondary: ["online tuition bangalore", "online tuition bengaluru", "home tuition bangalore online", "puc tuition bangalore", "online tutor bangalore"],
      related: [STATE_LINK, CBSE_LINK, ICSE_LINK, IB_LINK, C12],
    },
    sources: [
      { label: "KSEAB", url: "https://kseab.karnataka.gov.in/" },
      { label: "Karnataka Examinations Authority", url: "https://cetonline.karnataka.gov.in/kea/" },
    ],
  },

  hyderabad: {
    state: "Telangana",
    answer: {
      question: "How is school education organised in Hyderabad?",
      answer:
        "Hyderabad students on the Telangana state board take the SSC exam in Class 10, conducted by the Board of Secondary Education, Telangana. Classes 11 and 12 are the two-year Intermediate course (first and second year) under the Telangana Board of Intermediate Education, usually in junior colleges. Many Hyderabad schools follow CBSE, ICSE, IB or IGCSE instead, and Telugu is compulsory in Telangana schools.",
    },
    facts: [
      { label: "Class 10 board", value: "Board of Secondary Education, Telangana: SSC exam" },
      { label: "Classes 11–12", value: "Intermediate (first and second year) under the Telangana Board of Intermediate Education, usually in junior colleges" },
      { label: "Regional language", value: "Telugu is compulsory under the Telangana (Compulsory Teaching and Learning of Telugu in Schools) Act, 2018, across boards" },
      { label: "State entrance exam", value: "TG EAPCET (formerly EAMCET), for engineering, agriculture and pharmacy" },
    ],
    examPath: ["SSC (Class 10) or CBSE / ICSE Class 10", "Intermediate second year (Class 12)", "TG EAPCET / JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Hyderabad students most often need",
      intro: "Intermediate in Hyderabad is often combined with intensive entrance coaching.",
      items: [
        { title: "Concept gaps under coaching pressure", detail: "Students in integrated Intermediate and entrance programmes can fall behind on fundamentals while moving fast through problems." },
        { title: "SSC to Intermediate transition", detail: "The jump to the separate Intermediate subjects, often with a new college at the same time." },
        { title: "Telugu for students from other states", detail: "Support with the compulsory Telugu language subject." },
        { title: "Board exam marks inside a coaching timetable", detail: "Long junior-college days leave little time for board-style written answers, and Intermediate board papers still reward clearly written steps and derivations. A few sessions on answer presentation protect those marks." },
      ],
    },
    guide: {
      heading: "Online tuition for Hyderabad families",
      paragraphs: [
        "Many Hyderabad students spend long days in junior colleges with integrated entrance coaching. When a concept is missed in that pace, there is rarely time in class to go back. One-to-one online sessions are useful as a targeted repair channel: the student brings the specific topic that didn't land, and the mentor rebuilds it.",
        "For CBSE, ICSE, IB and IGCSE students in Hyderabad, sessions follow those boards. For state-board students, sessions follow the Telangana SSC and Intermediate textbooks.",
        "Intermediate students choose a group, most commonly MPC (Maths, Physics, Chemistry) for engineering or BiPC (Biology, Physics, Chemistry) for medicine and life sciences. The group decides the entrance path: TG EAPCET and JEE Main for MPC, and NEET-UG for BiPC. Sessions are planned around that group.",
      ],
    },
    faqs: [
      { question: "Do you cover CBSE schools in Hyderabad?", answer: "Yes. Sessions follow CBSE, ICSE, IB and IGCSE as well as the Telangana SSC and Intermediate syllabus, depending on the student's school." },
      { question: "What do MPC and BiPC mean in Intermediate?", answer: "They are the main Intermediate subject groups in Telangana: MPC is Maths, Physics and Chemistry, and BiPC is Biology, Physics and Chemistry. Sessions cover the subjects in the student's group." },
      { question: "Do you cover Telangana Intermediate (MPC, BiPC)?", answer: "Yes. Sessions cover Intermediate maths, physics, chemistry and biology for both first and second year, following the Telangana Board of Intermediate Education syllabus." },
      { question: "Can tuition run alongside entrance coaching?", answer: "Yes. Many students use 1-to-1 sessions to fix the specific concepts they missed in coaching, rather than as a second full course." },
    ],
    keywords: {
      secondary: ["online tuition hyderabad", "home tuition hyderabad online", "online tutor hyderabad", "intermediate tuition hyderabad", "ssc tuition hyderabad"],
      related: [STATE_LINK, CBSE_LINK, C12, IB_LINK, IGCSE_LINK],
    },
    sources: [
      { label: "Board of Secondary Education, Telangana", url: "https://bse.telangana.gov.in/" },
      { label: "Telangana Board of Intermediate Education", url: "https://tgbie.cgg.gov.in/" },
    ],
  },

  chennai: {
    state: "Tamil Nadu",
    answer: {
      question: "Which boards do Chennai students study under?",
      answer:
        "Chennai students study under the Tamil Nadu State Board, which follows a uniform state syllabus and conducts the SSLC exam in Class 10 and the Higher Secondary exam in Class 12, as well as under CBSE, ICSE, IB and IGCSE. Tamil is a compulsory language in Tamil Nadu schools. For state engineering admissions, TNEA counselling is based on Class 12 marks rather than a separate entrance exam.",
    },
    facts: [
      { label: "State board", value: "Tamil Nadu State Board; examinations by the Directorate of Government Examinations" },
      { label: "Class 10 exam", value: "SSLC" },
      { label: "Class 12 exam", value: "Higher Secondary (HSE, +2)" },
      { label: "Regional language", value: "Tamil is compulsory under the Tamil Nadu Tamil Learning Act, 2006" },
      { label: "Engineering admissions", value: "TNEA counselling, based on Class 12 marks" },
    ],
    examPath: ["SSLC (Class 10) or CBSE / ICSE Class 10", "Higher Secondary +2 (Class 12)", "TNEA counselling / JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Chennai students most often need",
      intro: "Because state engineering admission uses Class 12 marks, board scores carry particular weight.",
      items: [
        { title: "High-precision board answers", detail: "When admission depends on Class 12 marks, losing small marks to presentation matters." },
        { title: "NEET alongside the state syllabus", detail: "NEET is based on NCERT, so state-board students bridge the differences." },
        { title: "Tamil for students from other states", detail: "Support with the compulsory Tamil language subject." },
        { title: "Moving from the state board to CBSE, or back", detail: "Chennai families sometimes switch between the Tamil Nadu State Board and CBSE, especially at Class 11. The two syllabi order topics differently, so a student can be ahead in one chapter and behind in another." },
      ],
    },
    guide: {
      heading: "Online tuition for Chennai families",
      paragraphs: [
        "In Tamil Nadu, Class 12 marks directly shape state engineering admissions through TNEA counselling, so precision in the board paper matters more than in many states. One-to-one tuition helps by catching the small, repeated errors, such as missing steps, units or labels, that cost marks across a whole paper.",
        "Chennai students preparing for NEET or JEE on the state board benefit from a bridge plan that maps the state textbook to the NCERT content those exams draw on. Sessions follow CBSE, ICSE, IB and IGCSE for students on those boards.",
        "Tamil Nadu state-board schools follow a common syllabus and textbooks, often called Samacheer Kalvi. Because it differs from NCERT in order and emphasis, students switching between the state board and CBSE, or preparing for NEET or JEE, benefit from a topic-by-topic map of what each syllabus covers.",
      ],
    },
    faqs: [
      { question: "Does online tuition cover CBSE and ICSE schools in Chennai?", answer: "Yes. Sessions follow CBSE, ICSE, IB and IGCSE syllabuses, as well as the Tamil Nadu State Board for SSLC and Higher Secondary." },
      { question: "What is Samacheer Kalvi?", answer: "Samacheer Kalvi is the common name for Tamil Nadu's uniform system of school education, which brought the state's different streams of state-board schools under one syllabus and one set of textbooks." },
      { question: "Do you cover the Tamil Nadu State Board syllabus?", answer: "Yes. Sessions follow the Tamil Nadu State Board textbooks for SSLC and Higher Secondary, as well as CBSE, ICSE, IB and IGCSE." },
      { question: "Can state-board students prepare for NEET with online tuition?", answer: "Yes. Sessions bridge the state syllabus with the NCERT content NEET is based on, alongside board preparation." },
    ],
    keywords: {
      secondary: ["online tuition chennai", "home tuition chennai online", "online tutor chennai", "samacheer tuition online", "cbse tuition chennai"],
      related: [STATE_LINK, CBSE_LINK, C12, IGCSE_LINK, ICSE_LINK],
    },
    sources: [
      { label: "Directorate of Government Examinations, Tamil Nadu", url: "https://dge.tn.gov.in/" },
      { label: "TNEA", url: "https://www.tneaonline.org/" },
    ],
  },

  kolkata: {
    state: "West Bengal",
    answer: {
      question: "Which boards do Kolkata students study under?",
      answer:
        "Kolkata students on the state board take the Madhyamik Pariksha in Class 10, conducted by the West Bengal Board of Secondary Education (WBBSE), and the Higher Secondary (Uchcha Madhyamik) exam in Class 12, conducted by the West Bengal Council of Higher Secondary Education (WBCHSE). Kolkata also has many CBSE and ICSE schools. WBJEE is the state's engineering entrance exam.",
    },
    facts: [
      { label: "Class 10 board", value: "West Bengal Board of Secondary Education (WBBSE): Madhyamik Pariksha" },
      { label: "Class 12 board", value: "West Bengal Council of Higher Secondary Education (WBCHSE): Higher Secondary" },
      { label: "Other boards", value: "A long tradition of ICSE/ISC schools, plus CBSE, IB and IGCSE" },
      { label: "State entrance exam", value: "WBJEE, conducted by the West Bengal Joint Entrance Examinations Board" },
      { label: "Medium of instruction", value: "Bengali and English medium on the state boards; English in ICSE, ISC and CBSE schools" },
    ],
    examPath: ["Madhyamik (Class 10) or ICSE / CBSE Class 10", "Higher Secondary / ISC (Class 12)", "WBJEE / JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Kolkata students most often need",
      intro: "Kolkata's board mix shapes what students need.",
      items: [
        { title: "ICSE and ISC answer depth", detail: "Kolkata has a long ICSE tradition, and ICSE/ISC papers reward detailed, precise answers." },
        { title: "Madhyamik to Higher Secondary", detail: "The jump to separate science subjects in Class 11 under WBCHSE." },
        { title: "WBJEE alongside the board", detail: "Entrance practice in maths, physics and chemistry alongside Higher Secondary or ISC." },
        { title: "Detailed written answers", detail: "Whether on WBBSE, WBCHSE or ICSE, Kolkata students sit papers that reward long, well-organised written answers. Practising structure and precision often lifts marks without any new content." },
      ],
    },
    guide: {
      heading: "Online tuition for Kolkata families",
      paragraphs: [
        "Kolkata families often choose between the state board, ICSE and CBSE, and students sometimes switch after Class 10. A learning-gap assessment maps what was covered on the previous board, so sessions can close the specific differences rather than restart the subject.",
        "For students on ICSE and ISC, sessions focus on depth and written precision. For Madhyamik and Higher Secondary students, sessions follow WBBSE and WBCHSE textbooks, with English support for key terms where the student studies in Bengali.",
        "Many Kolkata state-board students study in Bengali medium, while ICSE, ISC and CBSE schools teach in English. Students who move between them at Class 11, which is common, meet both a new syllabus and new terminology at once, and a short bridge plan covering both makes the move much smoother.",
      ],
    },
    faqs: [
      { question: "Is ICSE common in Kolkata?", answer: "Kolkata has a long tradition of ICSE and ISC schools alongside the state board and CBSE. Sessions follow whichever board and prescribed textbooks the student's school uses." },
      { question: "What is the Madhyamik exam?", answer: "Madhyamik Pariksha is West Bengal's Class 10 board exam, conducted by WBBSE. Students then study Classes 11 and 12 under WBCHSE, which ends in the Higher Secondary (Uchcha Madhyamik) exam." },
      { question: "Do you cover Madhyamik and West Bengal Higher Secondary?", answer: "Yes. Sessions follow WBBSE and WBCHSE syllabuses, as well as ICSE/ISC, CBSE, IB and IGCSE." },
      { question: "Can tuition help with WBJEE?", answer: "Yes. Class 11 and 12 maths, physics and chemistry sessions can include WBJEE-style practice once board-level concepts are secure." },
    ],
    keywords: {
      secondary: ["online tuition kolkata", "home tuition kolkata online", "online tutor kolkata", "icse tuition kolkata", "madhyamik tuition online"],
      related: [ICSE_LINK, STATE_LINK, CBSE_LINK, C10, C12],
    },
    sources: [
      { label: "WBBSE", url: "https://wbbse.wb.gov.in/" },
      { label: "WBCHSE", url: "https://wbchse.wb.gov.in/" },
      { label: "WBJEEB", url: "https://wbjeeb.nic.in/" },
    ],
  },

  pune: {
    state: "Maharashtra",
    answer: {
      question: "Which boards do Pune students study under?",
      answer:
        "Pune students study under the Maharashtra State Board (MSBSHSE), which has its head office in Pune and conducts the SSC exam in Class 10 and the HSC exam in Class 12, as well as under CBSE, ICSE, IB and IGCSE. Classes 11 and 12 are usually taught in junior colleges, admitted through the centralised FYJC process, and Marathi is compulsory in schools across boards.",
    },
    facts: [
      { label: "State board", value: "Maharashtra State Board of Secondary and Higher Secondary Education (MSBSHSE), head office in Pune" },
      { label: "Class 10 / 12 exams", value: "SSC / HSC" },
      { label: "Classes 11–12", value: "Usually in junior colleges, with centralised FYJC online admission" },
      { label: "Regional language", value: "Marathi is compulsory across boards under the Maharashtra Compulsory Teaching and Learning of Marathi Language Act, 2020" },
      { label: "State entrance exam", value: "MHT CET" },
    ],
    examPath: ["SSC (Class 10) or CBSE / ICSE Class 10", "HSC (Class 12) in a junior college", "MHT CET / JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Pune students most often need",
      intro: "Pune's large student population across boards creates specific needs.",
      items: [
        { title: "Junior college transition", detail: "Moving into a junior college for Class 11, often with coaching added at the same time." },
        { title: "HSC with MHT CET or JEE", detail: "Board and entrance preparation side by side in Classes 11 and 12." },
        { title: "Marathi for students from other states", detail: "Support with the compulsory Marathi subject for families who have moved to Pune." },
        { title: "CBSE and ICSE students in a state-board city", detail: "Pune's CBSE and ICSE students often move into junior colleges that follow HSC. The switch in syllabus order and paper style at Class 11 is a predictable source of early gaps." },
      ],
    },
    guide: {
      heading: "Online tuition for Pune families",
      paragraphs: [
        "Pune has a large number of students in junior colleges and coaching programmes at the same time. One-to-one online sessions work well as a focused complement: the student brings the specific concepts they are stuck on, and a mentor rebuilds them without adding another full timetable.",
        "Sessions follow the board the student is on: SSC and HSC textbooks for state-board students, or CBSE, ICSE, IB and IGCSE for students in those schools.",
        "For students aiming at Maharashtra's engineering, pharmacy and agriculture colleges, MHT CET is taken in the PCM group (Physics, Chemistry, Maths) or the PCB group (Physics, Chemistry, Biology). Sessions in Classes 11 and 12 can be planned around the group the student will take alongside HSC.",
      ],
    },
    faqs: [
      { question: "Is the Maharashtra board based in Pune?", answer: "Yes. The Maharashtra State Board of Secondary and Higher Secondary Education has its head office in Pune and divisional boards across the state, including a Pune division." },
      { question: "What is FYJC admission?", answer: "FYJC (First Year Junior College) admission is Maharashtra's centralised online admission to Class 11 in junior colleges, including in the Pune region. Students apply after their Class 10 results, listing their college preferences." },
      { question: "Do you cover the Maharashtra State Board for Pune students?", answer: "Yes. Sessions follow MSBSHSE SSC and HSC textbooks, as well as CBSE, ICSE, IB and IGCSE." },
      { question: "Can tuition fit around junior college and coaching?", answer: "Yes. Sessions are scheduled around the student's college and coaching hours, and focus on the specific topics they need." },
    ],
    keywords: {
      secondary: ["online tuition pune", "home tuition pune online", "online tutor pune", "hsc tuition pune", "cbse tuition pune"],
      related: [STATE_LINK, CBSE_LINK, ICSE_LINK, C12, { label: "Online tuition in Mumbai", href: "/online-tuition/mumbai" }],
    },
    sources: [
      { label: "MSBSHSE", url: "https://mahahsscboard.in/" },
      { label: "State CET Cell, Maharashtra", url: "https://cetcell.mahacet.org/" },
    ],
  },

  ahmedabad: {
    state: "Gujarat",
    answer: {
      question: "Which boards do Ahmedabad students study under?",
      answer:
        "Ahmedabad students on the state board study under the Gujarat Secondary and Higher Secondary Education Board (GSEB), which conducts the SSC exam in Class 10 and the HSC exam in Class 12, in Science and General streams. Many Ahmedabad schools follow CBSE, ICSE, IB or IGCSE instead. Gujarati is compulsory in Gujarat schools, and GUJCET is the state entrance test for engineering and pharmacy.",
    },
    facts: [
      { label: "State board", value: "Gujarat Secondary and Higher Secondary Education Board (GSEB)" },
      { label: "Class 10 / 12 exams", value: "SSC / HSC (Science and General streams)" },
      { label: "Regional language", value: "Gujarati is compulsory across boards under the Gujarat Compulsory Teaching and Learning of Gujarati Language Act, 2023" },
      { label: "State entrance exam", value: "GUJCET, for engineering and pharmacy admissions" },
      { label: "Medium of instruction", value: "Gujarati and English medium on GSEB; English in CBSE, ICSE, IB and IGCSE schools" },
    ],
    examPath: ["SSC (Class 10) or CBSE Class 10", "HSC Science (Class 12)", "GUJCET / JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Ahmedabad students most often need",
      intro: "Ahmedabad students often balance a state or CBSE board with entrance preparation.",
      items: [
        { title: "Gujarati-medium to English terms", detail: "Students who studied in Gujarati medium often need key science and maths terms in English for entrance exams and college." },
        { title: "HSC Science with GUJCET or NEET", detail: "Board and entrance preparation side by side in Classes 11 and 12." },
        { title: "Board switches", detail: "Moving between GSEB and CBSE after Class 10, with topics covered differently." },
        { title: "English-medium terminology for entrance exams", detail: "JEE Main and NEET-UG papers are available in several languages, including Gujarati, but college teaching is often in English. Building English terminology early prevents a later transition gap." },
      ],
    },
    guide: {
      heading: "Online tuition for Ahmedabad families",
      paragraphs: [
        "Ahmedabad has both a strong state-board system and many CBSE and international schools, and students sometimes move between them. A learning-gap assessment maps exactly what is different, so sessions close those gaps instead of repeating what the student already knows.",
        "For Gujarati-medium students heading toward JEE, NEET or English-medium colleges, sessions can explain key terms in both languages where helpful, building confidence with English technical vocabulary without slowing the subject itself.",
        "Gujarat HSC Science students choose Group A (Physics, Chemistry, Maths) for engineering or Group B (Physics, Chemistry, Biology) for medical and life-science courses. The group decides whether GUJCET, JEE Main or NEET-UG is the relevant entrance exam, and sessions are planned to match.",
      ],
    },
    faqs: [
      { question: "Are JEE Main and NEET-UG available in Gujarati?", answer: "Yes. Both JEE Main and NEET-UG are offered in several Indian languages, including Gujarati. Sessions can use either language for key terms, depending on the student's plans." },
      { question: "What are Group A and Group B in Gujarat HSC Science?", answer: "They are the GSEB HSC Science subject groups: Group A is Physics, Chemistry and Maths, and Group B is Physics, Chemistry and Biology. Sessions cover the subjects in the student's group." },
      { question: "Do you cover the Gujarat board (GSEB) syllabus?", answer: "Yes. Sessions follow GSEB SSC and HSC textbooks, as well as CBSE, ICSE, IB and IGCSE." },
      { question: "Can tuition help with GUJCET?", answer: "Yes. HSC Science sessions can include GUJCET-style practice in physics, chemistry and maths once board concepts are secure." },
    ],
    keywords: {
      secondary: ["online tuition ahmedabad", "home tuition ahmedabad online", "online tutor ahmedabad", "gseb tuition online", "cbse tuition ahmedabad"],
      related: [STATE_LINK, CBSE_LINK, C10, C12, IB_LINK],
    },
    sources: [
      { label: "GSEB", url: "https://www.gseb.org/" },
      { label: "GUJCET", url: "https://gujcet.gseb.org/" },
    ],
  },
};
