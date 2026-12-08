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

  // --- Batch 1 (Dec 2026). Facts checked against each board's official site, listed in sources. ---

  patna: {
    state: "Bihar",
    answer: {
      question: "Which board do most Patna students study under?",
      answer:
        "Most Patna students on the state board study under the Bihar School Examination Board (BSEB), which conducts the Matric exam in Class 10 and the Intermediate exam in Class 12, in Science, Commerce and Arts streams. Many Patna schools are affiliated to CBSE, and a smaller number to ICSE. State-level entrance exams for courses such as pharmacy, paramedical and agriculture are run by the Bihar Combined Entrance Competitive Examination Board (BCECEB).",
    },
    facts: [
      { label: "State board", value: "Bihar School Examination Board (BSEB), headquartered in Patna" },
      { label: "Class 10 exam", value: "Matric (Annual Secondary School Examination)" },
      { label: "Class 12 exam", value: "Intermediate, in Science, Commerce and Arts streams" },
      { label: "Exam season", value: "BSEB exams are held early in the year, in February; the 2026 Intermediate exams ran from 2 to 13 February" },
      { label: "State entrance board", value: "BCECEB, which conducts BCECE and lateral-entry exams for professional courses" },
      { label: "Other boards in Patna", value: "CBSE schools are widespread; some schools follow ICSE/ISC" },
    ],
    examPath: ["BSEB Matric or CBSE Class 10", "BSEB Intermediate (Science) or CBSE Class 12", "JEE Main / NEET-UG / BCECE"],
    localGaps: {
      heading: "What Patna students most often need",
      intro: "Patna's board exams come early in the year and the jump into Intermediate Science is steep.",
      items: [
        { title: "Matric maths and science fundamentals", detail: "Algebra, geometry and the physics and chemistry numericals that Intermediate Science assumes are already solid." },
        { title: "Hindi-medium to English terms", detail: "Students who studied in Hindi medium often need maths and science terms in English before Intermediate, JEE or NEET. Sessions can explain key terms in both." },
        { title: "Intermediate Science with JEE or NEET", detail: "Board preparation and entrance preparation in the same two years, without losing the board syllabus to coaching." },
        { title: "An early exam calendar", detail: "Because BSEB exams start in February, revision has to begin earlier than on boards that examine in March, so the plan works back from the board date." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Patna families",
      paragraphs: [
        "Most Patna parents start by searching for a home tutor. A good one is hard to find for every subject, and harder to keep when they have to travel between Boring Road, Kankarbagh and Danapur in evening traffic. Online 1-to-1 tuition keeps what parents want from a home tutor, one teacher and one student, and removes the travel.",
        "Because BSEB and CBSE differ in question style and in exam timing, sessions start by confirming the board and the textbook. A BSEB Intermediate Science student and a CBSE Class 12 student need different plans even for the same chapter.",
        "Families outside Patna, in Muzaffarpur, Gaya, Bhagalpur, Darbhanga or Samastipur, get exactly the same sessions, since nothing depends on where the student lives.",
      ],
    },
    faqs: [
      { question: "Do you cover the Bihar Board (BSEB) syllabus?", answer: "Yes. Sessions follow the BSEB Matric and Intermediate syllabus and textbooks, as well as CBSE and ICSE, matched to the student's school." },
      { question: "Can my child study in Hindi and English?", answer: "Yes. Mentors can explain in Hindi and English, so a Hindi-medium student can learn the English terms that Intermediate, JEE and NEET use without slowing the subject down." },
      { question: "Is there a tutor who can come to our home in Patna?", answer: "No. Remedial One teaches online only, so nobody visits the house. Sessions are still one student and one mentor, live, with a shared whiteboard, which is why many Patna families use it instead of a home tutor." },
      { question: "Do you teach students outside Patna, elsewhere in Bihar?", answer: "Yes. Classes are online, so a student in Muzaffarpur, Gaya, Bhagalpur, Darbhanga or any other town gets the same mentor and the same sessions." },
    ],
    keywords: {
      secondary: ["home tuition in patna", "home tutor in patna", "online tuition patna", "bihar board tuition online", "online tutor patna"],
      related: [STATE_LINK, CBSE_LINK, C10, C12, { label: "Online tuition for Class 11", href: "/online-tuition/class-11" }],
    },
    sources: [
      { label: "Bihar School Examination Board", url: "https://biharboardonline.bihar.gov.in/" },
      { label: "BCECE Board", url: "https://bceceboard.bihar.gov.in/" },
    ],
  },

  lucknow: {
    state: "Uttar Pradesh",
    answer: {
      question: "Which boards do Lucknow students study under?",
      answer:
        "Lucknow students study under the Uttar Pradesh board (UP Madhyamik Shiksha Parishad, UPMSP), which conducts the High School exam in Class 10 and the Intermediate exam in Class 12, and under CBSE and CISCE. Lucknow has many ICSE and ISC schools, so all three boards are common. On the UP Board, Hindi is a compulsory subject in both High School and Intermediate.",
    },
    facts: [
      { label: "State board", value: "UP Madhyamik Shiksha Parishad (UPMSP), headquartered in Prayagraj" },
      { label: "Class 10 / 12 exams", value: "High School / Intermediate" },
      { label: "Compulsory subject", value: "Hindi is compulsory in UP Board High School and Intermediate" },
      { label: "Other boards in Lucknow", value: "Many CISCE (ICSE and ISC) schools, and CBSE schools" },
      { label: "Exam season", value: "UP Board exams usually begin in February; the 2026 exams started on 18 February with Hindi" },
    ],
    examPath: ["UP Board High School, ICSE or CBSE Class 10", "UP Board Intermediate, ISC or CBSE Class 12", "JEE Main / NEET-UG / CUET-UG"],
    localGaps: {
      heading: "What Lucknow students most often need",
      intro: "Lucknow's three-board mix shapes what students need from a tutor.",
      items: [
        { title: "ICSE and ISC answer-writing", detail: "ICSE and ISC papers reward fuller, well-structured answers, especially in English, science and history, which needs regular written practice." },
        { title: "Switching boards after Class 10", detail: "Moving from ICSE to CBSE or the UP Board for Class 11, or the other way, means a different textbook order and paper style." },
        { title: "Hindi as a scoring subject on the UP Board", detail: "Hindi is compulsory and is the first paper on the UP Board timetable, so grammar and writing practice matters as much as the science subjects." },
        { title: "Class 11 science after a broad Class 10", detail: "ICSE Class 10 covers many subjects; ISC and CBSE Class 11 science goes much deeper into fewer, so the first term needs close support." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Lucknow families",
      paragraphs: [
        "Lucknow parents usually search for a home tutor first. With families spread from Gomti Nagar to Aashiana and Jankipuram, the tutor you want is often on the other side of the city. Online 1-to-1 sessions keep the one-teacher-one-student format and drop the commute.",
        "Because Lucknow has so many ICSE and ISC schools next to CBSE and the UP Board, sessions begin by confirming the board and the school's textbooks. An ISC Physics student and a UP Board Intermediate student need different practice, even on the same chapter.",
        "Mentors can teach in English or Hindi, so UP Board students can work in the language they write their exams in.",
      ],
    },
    faqs: [
      { question: "Do you teach ICSE and ISC students in Lucknow?", answer: "Yes. Sessions follow the ICSE (Class 10) and ISC (Class 12) syllabus and answer style, as well as CBSE and the UP Board." },
      { question: "Do you cover the UP Board syllabus, including Hindi?", answer: "Yes. Sessions follow UP Board High School and Intermediate textbooks, and Hindi can be taught as a subject as well as used as the teaching language." },
      { question: "Is there a home tutor who can visit us in Lucknow?", answer: "No. Remedial One teaches online only, so there are no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can a student move from ICSE to ISC or CBSE with your help?", answer: "Yes. A learning-gap assessment maps what the student's Class 10 board covered against the Class 11 syllabus they are moving to, and sessions close the specific differences." },
    ],
    keywords: {
      secondary: ["home tuition in lucknow", "home tutor in lucknow", "online tuition lucknow", "icse tuition lucknow", "up board tuition online"],
      related: [ICSE_LINK, STATE_LINK, CBSE_LINK, C10, C12],
    },
    sources: [
      { label: "UP Madhyamik Shiksha Parishad", url: "https://upmsp.edu.in/" },
      { label: "CISCE", url: "https://cisce.org/" },
    ],
  },

  kanpur: {
    state: "Uttar Pradesh",
    answer: {
      question: "Which boards do Kanpur students study under?",
      answer:
        "Kanpur students study under the Uttar Pradesh board (UPMSP), which conducts the High School exam in Class 10 and the Intermediate exam in Class 12, and under CBSE and ICSE. Hindi is a compulsory subject on the UP Board in both years. Kanpur is also home to IIT Kanpur, and many students in the city aim at JEE alongside their Class 12 board exam.",
    },
    facts: [
      { label: "State board", value: "UP Madhyamik Shiksha Parishad (UPMSP)" },
      { label: "Class 10 / 12 exams", value: "High School / Intermediate" },
      { label: "Compulsory subject", value: "Hindi is compulsory in UP Board High School and Intermediate" },
      { label: "Other boards", value: "CBSE and ICSE schools across Kanpur" },
      { label: "Engineering entrance", value: "JEE Main and JEE Advanced; IIT Kanpur is in the city" },
    ],
    examPath: ["UP Board High School or CBSE / ICSE Class 10", "UP Board Intermediate or CBSE / ISC Class 12", "JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Kanpur students most often need",
      intro: "In Kanpur the pull towards JEE starts early, which shapes what students need.",
      items: [
        { title: "Board marks while preparing for JEE", detail: "Students in entrance coaching sometimes let the board syllabus slip; sessions keep both on track." },
        { title: "Class 9 and 10 maths for science", detail: "Algebra, trigonometry and graphs that Class 11 Physics and Maths depend on, fixed before they cost marks." },
        { title: "Hindi-medium to English terms", detail: "UP Board students who write in Hindi need the English terms used in JEE and NEET material and in college." },
        { title: "Hindi as a scoring paper", detail: "Hindi is compulsory on the UP Board, so grammar and writing practice is part of the plan, not an afterthought." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Kanpur families",
      paragraphs: [
        "Kanpur parents usually search for a home tutor. The tutors with the strongest maths and science are in demand and rarely free in the evening slot you need. Online 1-to-1 sessions let the mentor be chosen for the subject and board, not for where they live.",
        "Many Kanpur students combine school with JEE or NEET coaching. One-to-one sessions fit around both and focus on the specific chapters the student is behind on, rather than repeating what coaching already covers.",
        "Mentors can teach in Hindi or English, so a UP Board student can learn in the language they write the exam in, while picking up the English terms they will need later.",
      ],
    },
    faqs: [
      { question: "Do you cover UP Board and CBSE students in Kanpur?", answer: "Yes. Sessions follow UP Board High School and Intermediate textbooks as well as CBSE and ICSE, matched to the student's school." },
      { question: "Can tuition help a student preparing for JEE in Kanpur?", answer: "Yes. Class 11 and 12 sessions secure the board concepts in physics, chemistry and maths that JEE builds on, and can add JEE-style practice once those are solid." },
      { question: "Does a tutor come to the house in Kanpur?", answer: "No. Teaching is online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can my child be taught in Hindi?", answer: "Yes. Mentors can teach in Hindi, English or a mix, and help Hindi-medium students learn the English technical terms they will meet later." },
    ],
    keywords: {
      secondary: ["home tuition in kanpur", "home tutor in kanpur", "online tuition kanpur", "up board tuition kanpur", "online tutor kanpur"],
      related: [STATE_LINK, CBSE_LINK, C10, C12, { label: "Online physics tuition", href: "/online-tuition/physics" }],
    },
    sources: [
      { label: "UP Madhyamik Shiksha Parishad", url: "https://upmsp.edu.in/" },
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
    ],
  },

  noida: {
    state: "Uttar Pradesh",
    answer: {
      question: "Which boards do Noida students study under?",
      answer:
        "Noida is in Gautam Buddh Nagar district of Uttar Pradesh, part of Delhi NCR. Most of its private schools are affiliated to CBSE, with others following ICSE, IB or Cambridge IGCSE. State-board schools follow the UP Board (UPMSP), which conducts the High School exam in Class 10 and the Intermediate exam in Class 12.",
    },
    facts: [
      { label: "Location", value: "Gautam Buddh Nagar district, Uttar Pradesh, in Delhi NCR" },
      { label: "Most common board", value: "CBSE, followed by ICSE, IB and IGCSE schools" },
      { label: "State board", value: "UP Madhyamik Shiksha Parishad (UPMSP): High School (Class 10), Intermediate (Class 12)" },
      { label: "Compulsory subject on the UP Board", value: "Hindi, in High School and Intermediate" },
      { label: "Undergraduate admission nearby", value: "Delhi University and many central universities admit through CUET-UG" },
    ],
    examPath: ["CBSE / ICSE / UP Board Class 10", "CBSE / ISC / UP Board Class 12", "JEE Main / NEET-UG / CUET-UG"],
    localGaps: {
      heading: "What Noida students most often need",
      intro: "Noida's mostly-CBSE schools and NCR university options shape what students need.",
      items: [
        { title: "Competency-based CBSE questions", detail: "The case-based and assertion-reason questions in current CBSE papers, which need practice beyond the textbook exercises." },
        { title: "CUET alongside Class 12", detail: "Domain-subject practice for CUET-UG, which Delhi University and many central universities use." },
        { title: "Moving between NCR schools", detail: "Families moving between Delhi, Noida and Gurugram sometimes change board as well, and a short bridge plan avoids repeated or missed topics." },
        { title: "Busy evenings", detail: "With long commutes for parents and activities for children, a fixed weekly slot that needs no travel is often the only one that holds." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Noida families",
      paragraphs: [
        "Noida parents usually search for a home tutor first. In practice the tutor has to cross several sectors in evening traffic, clear the society gate, and often cancels when the route is jammed. Online 1-to-1 sessions keep the personal attention and start on time.",
        "Because most Noida schools are CBSE, sessions usually map to the NCERT chapter the school is teaching and to the current CBSE paper pattern. Students in ICSE, IB or IGCSE schools get sessions that follow those boards instead.",
        "The same applies across the Noida Expressway, Noida Extension and Greater Noida: the mentor is chosen for the subject and board, not for which sector they live in.",
      ],
    },
    faqs: [
      { question: "Do you follow the CBSE and NCERT syllabus for Noida schools?", answer: "Yes. For CBSE students, sessions follow the NCERT chapter the school is teaching and the current CBSE paper pattern, including competency-based questions." },
      { question: "Do you cover Greater Noida and Noida Extension?", answer: "Yes. Sessions are online, so Greater Noida, Greater Noida West and every Noida sector are covered the same way." },
      { question: "Can a tutor visit our society in Noida?", answer: "No. Remedial One teaches online only, so nobody visits the flat. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can Class 12 sessions include CUET preparation?", answer: "Yes. Class 12 sessions can add CUET-UG domain-subject practice alongside the board syllabus." },
    ],
    keywords: {
      secondary: ["home tuition in noida", "home tutor in noida", "online tuition noida", "cbse tuition noida", "home tuition greater noida"],
      related: [CBSE_LINK, ICSE_LINK, C10, C12, { label: "Online tuition in Delhi", href: "/online-tuition/delhi" }],
    },
    sources: [
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
      { label: "UP Madhyamik Shiksha Parishad", url: "https://upmsp.edu.in/" },
    ],
  },

  jaipur: {
    state: "Rajasthan",
    answer: {
      question: "Which boards do Jaipur students study under?",
      answer:
        "Jaipur students on the state board study under the Board of Secondary Education, Rajasthan (BSER, often called RBSE), headquartered in Ajmer. It conducts the Secondary exam in Class 10 and the Senior Secondary exam in Class 12, in Arts, Science and Commerce. Many Jaipur schools are affiliated to CBSE instead, with some following ICSE or international boards.",
    },
    facts: [
      { label: "State board", value: "Board of Secondary Education, Rajasthan (BSER / RBSE), headquartered in Ajmer" },
      { label: "Class 10 exam", value: "Secondary (Madhyamik) Examination" },
      { label: "Class 12 exam", value: "Senior Secondary (Uchch Madhyamik) Examination, in Arts, Science and Commerce" },
      { label: "Pass mark", value: "33% in each subject" },
      { label: "Other boards in Jaipur", value: "CBSE schools are widespread, with some ICSE and international-board schools" },
    ],
    examPath: ["RBSE Secondary or CBSE Class 10", "RBSE Senior Secondary (Science) or CBSE Class 12", "JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Jaipur students most often need",
      intro: "Jaipur students often split between RBSE and CBSE, and between Hindi and English medium.",
      items: [
        { title: "RBSE to CBSE (or back) after Class 10", detail: "A different textbook order and paper style in Class 11, with chapters that one board covered and the other didn't." },
        { title: "Hindi-medium to English terms", detail: "Science and maths vocabulary in English for students heading towards JEE, NEET or English-medium colleges." },
        { title: "Senior Secondary Science with entrance prep", detail: "Board and entrance preparation together, with the board syllabus protected." },
        { title: "Middle-school maths gaps", detail: "Fractions, ratios, algebra and geometry from Classes 6–8, which show up as lost marks in Class 9 and 10." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Jaipur families",
      paragraphs: [
        "Jaipur parents usually look for a home tutor first, and the right one for a particular board and subject may live across town from Mansarovar or Vidhyadhar Nagar. Online 1-to-1 sessions keep the personal attention and remove the travel.",
        "Because RBSE and CBSE differ in textbooks and question style, the first session confirms the board and the school's books, and the learning-gap assessment works from there.",
        "Mentors can teach in Hindi or English, so RBSE students can work in the language they write the exam in while picking up the English terms they will need later.",
      ],
    },
    faqs: [
      { question: "Do you cover the Rajasthan Board (RBSE) syllabus?", answer: "Yes. Sessions follow the RBSE Secondary and Senior Secondary syllabus and textbooks, as well as CBSE and ICSE." },
      { question: "Can my child be taught in Hindi?", answer: "Yes. Mentors can teach in Hindi, English or a mix, depending on the student's medium of instruction." },
      { question: "Will a tutor come to our home in Jaipur?", answer: "No. Remedial One teaches online only, with no home visits. Each session is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can sessions help a student switching from RBSE to CBSE?", answer: "Yes. A learning-gap assessment maps the RBSE Class 10 coverage against the CBSE Class 11 syllabus, and sessions close the specific differences." },
    ],
    keywords: {
      secondary: ["home tuition in jaipur", "home tutor in jaipur", "online tuition jaipur", "rbse tuition online", "cbse tuition jaipur"],
      related: [STATE_LINK, CBSE_LINK, C10, C12, { label: "Online maths tuition", href: "/online-tuition/maths" }],
    },
    sources: [
      { label: "Board of Secondary Education, Rajasthan", url: "https://rajeduboard.rajasthan.gov.in/" },
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
    ],
  },

  indore: {
    state: "Madhya Pradesh",
    answer: {
      question: "Which boards do Indore students study under?",
      answer:
        "Indore students on the state board study under the Madhya Pradesh Board of Secondary Education (MPBSE), which conducts the High School exam in Class 10 and the Higher Secondary exam in Class 12. MPBSE main exams are held in February. Many Indore schools are affiliated to CBSE instead, with some following ICSE.",
    },
    facts: [
      { label: "State board", value: "Madhya Pradesh Board of Secondary Education (MPBSE), Bhopal" },
      { label: "Class 10 / 12 exams", value: "High School / Higher Secondary" },
      { label: "Exam season", value: "February; the 2027 Higher Secondary exams are scheduled from 17 February to 19 March" },
      { label: "Other boards in Indore", value: "CBSE schools are widespread, with some ICSE schools" },
      { label: "Higher education in the city", value: "Indore has both an IIT and an IIM" },
    ],
    examPath: ["MPBSE High School or CBSE Class 10", "MPBSE Higher Secondary or CBSE Class 12", "JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Indore students most often need",
      intro: "Indore students often add coaching early, which changes what they need from tuition.",
      items: [
        { title: "Board syllabus alongside coaching", detail: "Coaching moves fast through problems; one-to-one sessions fix the board concepts that get skipped." },
        { title: "MPBSE to CBSE after Class 10", detail: "Different textbook order and question style in Class 11." },
        { title: "Early exam calendar", detail: "With MPBSE exams in February, revision has to start earlier than on boards that examine in March." },
        { title: "Hindi-medium to English terms", detail: "English science and maths vocabulary for entrance exams and college, taught without slowing the subject." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Indore families",
      paragraphs: [
        "Indore parents usually search for a home tutor first. Between school, coaching and the drive from Vijay Nagar to Rau or Bhawarkua, a regular home-tutor slot is hard to hold. Online 1-to-1 sessions keep the personal attention and need no travel.",
        "Sessions start by confirming the board. An MPBSE Higher Secondary student and a CBSE Class 12 student need different practice even on the same chapter, and the February MPBSE calendar changes when revision starts.",
        "Mentors can teach in Hindi or English, and help Hindi-medium students learn the English terms used in JEE, NEET and college.",
      ],
    },
    faqs: [
      { question: "Do you cover the MP Board (MPBSE) syllabus?", answer: "Yes. Sessions follow MPBSE High School and Higher Secondary textbooks, as well as CBSE and ICSE." },
      { question: "When are MP Board exams, and when should revision start?", answer: "MPBSE main exams are held in February. Revision plans work back from the published timetable, so serious revision usually starts in the winter term." },
      { question: "Does a tutor visit the house in Indore?", answer: "No. Teaching is online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can sessions fit around coaching classes?", answer: "Yes. The weekly slot is agreed around school and coaching hours, and sessions focus on the chapters the student is behind on." },
    ],
    keywords: {
      secondary: ["home tuition in indore", "home tutor in indore", "online tuition indore", "mp board tuition online", "cbse tuition indore"],
      related: [STATE_LINK, CBSE_LINK, C10, C12, { label: "Online tuition in Bhopal", href: "/online-tuition/bhopal" }],
    },
    sources: [
      { label: "MPBSE", url: "https://mpbse.nic.in/" },
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
    ],
  },

  chandigarh: {
    state: "Chandigarh (Union Territory), with Mohali (Punjab) and Panchkula (Haryana)",
    answer: {
      question: "Which boards do students in the Chandigarh tricity study under?",
      answer:
        "Chandigarh has no school board of its own, so its government schools are affiliated to CBSE and follow NCERT and CBSE curricula; most private schools are CBSE too. Mohali is in Punjab, where state-board schools follow the Punjab School Education Board (PSEB), headquartered in Mohali. Panchkula is in Haryana, where state-board schools follow the Board of School Education Haryana (BSEH).",
    },
    facts: [
      { label: "Chandigarh", value: "No separate board; government schools are affiliated to CBSE" },
      { label: "Mohali (SAS Nagar)", value: "Punjab: state board is PSEB, headquartered in Mohali" },
      { label: "Panchkula", value: "Haryana: state board is BSEH, headquartered in Bhiwani" },
      { label: "Punjabi", value: "Punjabi is compulsory in Punjab schools under the Punjab Punjabi and Other Languages Learning Act, 2008" },
      { label: "Other boards", value: "ICSE and international-board schools across the tricity" },
    ],
    examPath: ["CBSE / PSEB / BSEH Class 10", "CBSE / PSEB / BSEH Class 12", "JEE Main / NEET-UG / CUET-UG"],
    localGaps: {
      heading: "What tricity students most often need",
      intro: "Three administrations and three boards within a few kilometres create some specific needs.",
      items: [
        { title: "Changing board when moving within the tricity", detail: "A move from Chandigarh to Mohali or Panchkula can mean a switch between CBSE, PSEB and BSEH, with different textbooks and paper patterns." },
        { title: "Punjabi for Punjab schools", detail: "Students who move into Mohali schools from other states may need support with compulsory Punjabi." },
        { title: "Competency-based CBSE questions", detail: "Case-based and assertion-reason questions in current CBSE papers, which need regular practice." },
        { title: "Class 11 science after Class 10", detail: "The step up in physics, chemistry and maths that entrance exams build on." },
      ],
    },
    guide: {
      heading: "A home tutor alternative across Chandigarh, Mohali and Panchkula",
      paragraphs: [
        "Tricity parents usually search for a home tutor in Chandigarh or Mohali. A tutor based in one city is often reluctant to travel to another for an evening session. Online 1-to-1 sessions remove that limit, so the mentor is chosen for the subject and board.",
        "Because the tricity mixes CBSE, PSEB and BSEH, sessions always start by confirming the student's board and textbooks. The learning-gap assessment works from that syllabus, not a generic one.",
        "Families in Zirakpur, Kharar and New Chandigarh get the same sessions as those in the sectors.",
      ],
    },
    faqs: [
      { question: "Do you cover PSEB students in Mohali and BSEH students in Panchkula?", answer: "Yes. Sessions follow the Punjab School Education Board or the Board of School Education Haryana syllabus where that is the student's board, as well as CBSE and ICSE." },
      { question: "Does Chandigarh have its own school board?", answer: "No. Chandigarh's government schools are affiliated to CBSE and follow the NCERT and CBSE curricula, and most private schools are CBSE too." },
      { question: "Can a tutor come to our home in Chandigarh or Mohali?", answer: "No. Remedial One teaches online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Do you cover Zirakpur and Kharar?", answer: "Yes. Sessions are online, so Zirakpur, Kharar, New Chandigarh and the rest of the tricity are covered the same way." },
    ],
    keywords: {
      secondary: ["home tuition in chandigarh", "home tutor in chandigarh", "home tuition in mohali", "home tutor in mohali", "online tuition chandigarh"],
      related: [CBSE_LINK, STATE_LINK, C10, C12, ICSE_LINK],
    },
    sources: [
      { label: "Samagra Shiksha Chandigarh: schooling facilities", url: "https://ssachd.nic.in/page/viewpage/149" },
      { label: "Punjab School Education Board", url: "https://www.pseb.ac.in/" },
      { label: "Board of School Education Haryana", url: "https://bseh.org.in/" },
    ],
  },

  dehradun: {
    state: "Uttarakhand",
    answer: {
      question: "Which boards do Dehradun students study under?",
      answer:
        "Dehradun students on the state board study under the Uttarakhand Board of School Education (UBSE), headquartered in Ramnagar, which conducts the High School exam in Class 10 and the Intermediate exam in Class 12. Dehradun is also known for its many CBSE and CISCE (ICSE and ISC) schools, including well-known day and residential schools.",
    },
    facts: [
      { label: "State board", value: "Uttarakhand Board of School Education (UBSE), Ramnagar" },
      { label: "Class 10 / 12 exams", value: "High School / Intermediate" },
      { label: "Other boards in Dehradun", value: "Many CBSE and CISCE (ICSE / ISC) schools, including residential schools" },
      { label: "Board formed", value: "UBSE was set up in 2001, after the state was formed" },
      { label: "Entrance exams", value: "JEE Main, NEET-UG and CUET-UG for most undergraduate admissions" },
    ],
    examPath: ["UBSE High School or CBSE / ICSE Class 10", "UBSE Intermediate or CBSE / ISC Class 12", "JEE Main / NEET-UG / CUET-UG"],
    localGaps: {
      heading: "What Dehradun students most often need",
      intro: "Dehradun's mix of state, CBSE and ICSE schools shapes what students need.",
      items: [
        { title: "ICSE and ISC answer-writing", detail: "Fuller, structured answers in English, science and humanities, practised regularly." },
        { title: "Residential-school students during holidays", detail: "Boarding students often need catch-up during term breaks, with a mentor who can continue online once term restarts." },
        { title: "UBSE to CBSE after Class 10", detail: "Different textbook order and paper style in Class 11." },
        { title: "Class 11 science", detail: "The step up in physics, chemistry and maths that JEE and NEET build on." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Dehradun families",
      paragraphs: [
        "Dehradun parents usually search for a home tutor first. Hilly roads, rain and the drive between Rajpur Road, Prem Nagar and Clement Town mean a home tutor's schedule often slips. Online 1-to-1 sessions hold the same slot every week.",
        "With UBSE, CBSE, ICSE and ISC schools all common, the first step is confirming the board and the school's textbooks so sessions match exactly what the student is tested on.",
        "For students at residential schools, online sessions can continue wherever the student is: at home in the holidays and, where the school allows, during term.",
      ],
    },
    faqs: [
      { question: "Do you cover the Uttarakhand Board (UBSE)?", answer: "Yes. Sessions follow UBSE High School and Intermediate textbooks, as well as CBSE, ICSE and ISC." },
      { question: "Can boarding-school students take sessions during the holidays?", answer: "Yes. Sessions are online, so a student can continue with the same mentor at home during breaks, and during term where the school allows it." },
      { question: "Will a tutor visit our home in Dehradun?", answer: "No. Teaching is online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Do you teach ISC Class 11 and 12?", answer: "Yes. ISC physics, chemistry, maths, biology, computer science and English are covered, following the ISC syllabus and answer style." },
    ],
    keywords: {
      secondary: ["home tuition in dehradun", "home tutor in dehradun", "online tuition dehradun", "icse tuition dehradun", "online tutor dehradun"],
      related: [STATE_LINK, ICSE_LINK, CBSE_LINK, C10, C12],
    },
    sources: [
      { label: "Uttarakhand Board of School Education", url: "https://ubse.uk.gov.in/" },
      { label: "CISCE", url: "https://cisce.org/" },
    ],
  },

  ranchi: {
    state: "Jharkhand",
    answer: {
      question: "Which boards do Ranchi students study under?",
      answer:
        "Ranchi students on the state board study under the Jharkhand Academic Council (JAC), headquartered in Ranchi, which conducts the Matric exam in Class 10 and the Intermediate exam in Class 12. Many Ranchi schools are affiliated to CBSE or ICSE instead. State-level entrance exams for professional courses are conducted by the Jharkhand Combined Entrance Competitive Examination Board (JCECEB).",
    },
    facts: [
      { label: "State board", value: "Jharkhand Academic Council (JAC), Ranchi" },
      { label: "Class 10 / 12 exams", value: "Matric / Intermediate" },
      { label: "Exam season", value: "February; in 2026 the Matric exams ran from 3 to 17 February, with Intermediate in the afternoon shift" },
      { label: "State entrance board", value: "JCECEB, for state-level entrance exams to professional courses" },
      { label: "Other boards in Ranchi", value: "CBSE and ICSE schools" },
    ],
    examPath: ["JAC Matric or CBSE / ICSE Class 10", "JAC Intermediate or CBSE / ISC Class 12", "JEE Main / NEET-UG / JCECEB exams"],
    localGaps: {
      heading: "What Ranchi students most often need",
      intro: "Ranchi's board mix and early exam calendar shape what students need.",
      items: [
        { title: "Early revision for a February exam", detail: "JAC exams start in early February, so revision plans have to begin before the winter break." },
        { title: "JAC to CBSE (or back) after Class 10", detail: "Different textbook order and paper style in Class 11." },
        { title: "Hindi-medium to English terms", detail: "English science and maths vocabulary for entrance exams and college." },
        { title: "Intermediate Science with JEE or NEET", detail: "Board and entrance preparation side by side, with the board syllabus protected." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Ranchi families",
      paragraphs: [
        "Ranchi parents usually search for a home tutor first. Good maths and science tutors are few in each neighbourhood, so families from Harmu to Bariatu often wait for one. Online 1-to-1 sessions widen the choice and remove the travel.",
        "Because JAC exams start in early February, sessions for Classes 10 and 12 plan revision backwards from the board date. CBSE and ICSE students get plans built on their own boards' timetables.",
        "Mentors can teach in Hindi or English, which helps students moving from Hindi-medium schooling into English-medium entrance preparation.",
      ],
    },
    faqs: [
      { question: "Do you cover the Jharkhand Academic Council (JAC) syllabus?", answer: "Yes. Sessions follow JAC Matric and Intermediate textbooks, as well as CBSE and ICSE." },
      { question: "When are JAC board exams?", answer: "JAC Matric and Intermediate exams are held in February. Revision plans work back from the published timetable." },
      { question: "Does a tutor come home in Ranchi?", answer: "No. Remedial One teaches online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can my child be taught in Hindi?", answer: "Yes. Mentors can teach in Hindi, English or a mix, depending on the student's medium." },
    ],
    keywords: {
      secondary: ["home tuition in ranchi", "home tutor in ranchi", "online tuition ranchi", "jac board tuition online", "cbse tuition ranchi"],
      related: [STATE_LINK, CBSE_LINK, ICSE_LINK, C10, C12],
    },
    sources: [
      { label: "Jharkhand Academic Council", url: "https://jac.jharkhand.gov.in/" },
      { label: "JCECEB", url: "https://jceceb.jharkhand.gov.in/" },
    ],
  },

  bhopal: {
    state: "Madhya Pradesh",
    answer: {
      question: "Which boards do Bhopal students study under?",
      answer:
        "Bhopal is the headquarters of the Madhya Pradesh Board of Secondary Education (MPBSE), which conducts the High School exam in Class 10 and the Higher Secondary exam in Class 12, with main exams in February. Many Bhopal schools are affiliated to CBSE instead, with some following ICSE.",
    },
    facts: [
      { label: "State board", value: "Madhya Pradesh Board of Secondary Education (MPBSE), headquartered in Bhopal" },
      { label: "Class 10 / 12 exams", value: "High School / Higher Secondary" },
      { label: "Exam season", value: "February; the 2027 Higher Secondary exams are scheduled from 17 February to 19 March" },
      { label: "Supplementary exams", value: "Held in June for students who need to clear a subject" },
      { label: "Other boards in Bhopal", value: "CBSE schools are widespread, with some ICSE schools" },
    ],
    examPath: ["MPBSE High School or CBSE Class 10", "MPBSE Higher Secondary or CBSE Class 12", "JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Bhopal students most often need",
      intro: "Bhopal's MPBSE and CBSE split shapes what students need from a tutor.",
      items: [
        { title: "Early revision for a February exam", detail: "MPBSE exams start in February, so revision has to begin earlier than on March boards." },
        { title: "Clearing a supplementary exam", detail: "Focused, chapter-by-chapter work for a student who needs to clear a subject in the June supplementary exams." },
        { title: "MPBSE to CBSE after Class 10", detail: "Different textbook order and paper style in Class 11." },
        { title: "Hindi-medium to English terms", detail: "English science and maths vocabulary for entrance exams and college." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Bhopal families",
      paragraphs: [
        "Bhopal parents usually search for a home tutor first. Families spread from Kolar Road to Awadhpuri and Bairagarh, and a good tutor's evening slots fill fast. Online 1-to-1 sessions widen the choice and need no travel.",
        "Because MPBSE and CBSE differ in textbooks and question style, sessions start by confirming the board. MPBSE plans also account for the February exam calendar and, where needed, the June supplementary exams.",
        "Mentors can teach in Hindi or English, so MPBSE students can learn in the language they write the exam in.",
      ],
    },
    faqs: [
      { question: "Do you cover the MP Board (MPBSE) syllabus in Bhopal?", answer: "Yes. Sessions follow MPBSE High School and Higher Secondary textbooks, as well as CBSE and ICSE." },
      { question: "Can you help with an MP Board supplementary exam?", answer: "Yes. Sessions focus on the chapters and question types for the subject the student needs to clear, working back from the supplementary exam date." },
      { question: "Will a tutor visit our home in Bhopal?", answer: "No. Teaching is online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can my child be taught in Hindi?", answer: "Yes. Mentors can teach in Hindi, English or a mix." },
    ],
    keywords: {
      secondary: ["home tuition in bhopal", "home tutor in bhopal", "online tuition bhopal", "mp board tuition bhopal", "cbse tuition bhopal"],
      related: [STATE_LINK, CBSE_LINK, C10, C12, { label: "Online tuition in Indore", href: "/online-tuition/indore" }],
    },
    sources: [
      { label: "MPBSE", url: "https://mpbse.nic.in/" },
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
    ],
  },

  gurugram: {
    state: "Haryana",
    answer: {
      question: "Which boards do Gurugram students study under?",
      answer:
        "Gurugram (Gurgaon), in Haryana and part of Delhi NCR, has a wide mix of boards: many CBSE schools, ICSE schools, and a large number of IB and Cambridge IGCSE schools. State-board schools follow the Board of School Education Haryana (BSEH), headquartered in Bhiwani, which conducts the Secondary exam in Class 10 and the Senior Secondary exam in Class 12.",
    },
    facts: [
      { label: "Location", value: "Haryana, in Delhi NCR" },
      { label: "Boards in the city", value: "CBSE, ICSE, IB and Cambridge IGCSE schools" },
      { label: "State board", value: "Board of School Education Haryana (BSEH), Bhiwani" },
      { label: "Class 10 / 12 exams on BSEH", value: "Secondary / Senior Secondary" },
      { label: "Undergraduate admission nearby", value: "Delhi University and many central universities admit through CUET-UG" },
    ],
    examPath: ["CBSE / ICSE / IGCSE / BSEH Class 10", "CBSE / ISC / IB Diploma / BSEH Class 12", "JEE Main / NEET-UG / CUET-UG / university applications abroad"],
    localGaps: {
      heading: "What Gurugram students most often need",
      intro: "Gurugram's board mix is one of the widest in India, which creates specific needs.",
      items: [
        { title: "IB and IGCSE to CBSE or ISC", detail: "Students who move to an Indian board for Classes 11 and 12, often for JEE, NEET or CUET, meet a different syllabus order and exam style." },
        { title: "IB Diploma and IGCSE support", detail: "Concept-level help in IB and IGCSE maths and sciences, following the student's own course." },
        { title: "Competency-based CBSE questions", detail: "Case-based and assertion-reason questions in current CBSE papers." },
        { title: "Traffic-proof scheduling", detail: "A weekly slot that doesn't depend on a tutor getting across Golf Course Road or Sohna Road at rush hour." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Gurugram families",
      paragraphs: [
        "Gurugram parents usually search for a home tutor in Gurgaon first. Evening traffic on Golf Course Road, Sohna Road and the Dwarka Expressway makes a home tutor's timing unreliable. Online 1-to-1 sessions start on time and the mentor is chosen for the board and subject.",
        "With CBSE, ICSE, IB and IGCSE schools all common, the first session confirms the board and the school's course, and the learning-gap assessment works from that syllabus.",
        "Families who move between Delhi, Noida and Gurugram, or into Gurugram from abroad, often change board too; a short bridge plan maps what the new board expects.",
      ],
    },
    faqs: [
      { question: "Do you teach IB and IGCSE students in Gurugram?", answer: "Yes. Sessions follow the student's IB or Cambridge IGCSE course, as well as CBSE, ICSE and the Haryana board." },
      { question: "Can my child move from IGCSE to CBSE for Class 11?", answer: "Many students do. A learning-gap assessment maps the IGCSE coverage against the CBSE Class 11 syllabus, and sessions close the specific differences." },
      { question: "Does a tutor visit homes in Gurugram (Gurgaon)?", answer: "No. Remedial One teaches online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Do you cover New Gurugram and the Dwarka Expressway sectors?", answer: "Yes. Sessions are online, so every sector is covered the same way." },
    ],
    keywords: {
      secondary: ["home tuition in gurgaon", "home tutor in gurgaon", "home tuition in gurugram", "online tuition gurgaon", "ib tuition gurgaon"],
      related: [IB_LINK, IGCSE_LINK, CBSE_LINK, C12, { label: "Online tuition in Delhi", href: "/online-tuition/delhi" }],
    },
    sources: [
      { label: "Board of School Education Haryana", url: "https://bseh.org.in/" },
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
    ],
  },

  ghaziabad: {
    state: "Uttar Pradesh",
    answer: {
      question: "Which boards do Ghaziabad students study under?",
      answer:
        "Ghaziabad, in Uttar Pradesh and part of Delhi NCR, has many CBSE schools, especially in Indirapuram, Vaishali and Raj Nagar Extension, along with ICSE schools and UP Board schools. The UP Board (UPMSP) conducts the High School exam in Class 10 and the Intermediate exam in Class 12, and Hindi is compulsory in both.",
    },
    facts: [
      { label: "Location", value: "Ghaziabad district, Uttar Pradesh, in Delhi NCR" },
      { label: "Common boards", value: "CBSE and the UP Board, with some ICSE schools" },
      { label: "State board", value: "UP Madhyamik Shiksha Parishad (UPMSP): High School (Class 10), Intermediate (Class 12)" },
      { label: "Compulsory subject on the UP Board", value: "Hindi, in High School and Intermediate" },
      { label: "Undergraduate admission nearby", value: "Delhi University and many central universities admit through CUET-UG" },
    ],
    examPath: ["CBSE / UP Board / ICSE Class 10", "CBSE / UP Board / ISC Class 12", "JEE Main / NEET-UG / CUET-UG"],
    localGaps: {
      heading: "What Ghaziabad students most often need",
      intro: "Ghaziabad's mix of CBSE and UP Board schools, next to Delhi, shapes what students need.",
      items: [
        { title: "UP Board to CBSE (or back)", detail: "Different textbook order, question style and language of the paper when a student changes board." },
        { title: "Competency-based CBSE questions", detail: "Case-based and assertion-reason questions in current CBSE papers." },
        { title: "CUET alongside Class 12", detail: "Domain-subject practice for CUET-UG, which Delhi University uses." },
        { title: "Hindi as a scoring subject", detail: "Grammar and writing practice for the compulsory UP Board Hindi paper." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Ghaziabad families",
      paragraphs: [
        "Ghaziabad parents usually search for a home tutor first. In big societies from Indirapuram to Raj Nagar Extension, the tutor spends much of the evening in traffic and at the gate. Online 1-to-1 sessions keep the same weekly slot with no travel.",
        "Because Ghaziabad has both CBSE and UP Board schools, sessions start by confirming the board. CBSE students follow the NCERT chapters and the current paper pattern; UP Board students follow their own textbooks, in Hindi or English.",
        "Families who move across the Delhi border, or between Ghaziabad and Noida, get a bridge plan if the board changes with the school.",
      ],
    },
    faqs: [
      { question: "Do you cover both CBSE and UP Board students in Ghaziabad?", answer: "Yes. Sessions follow the student's own board, CBSE, UP Board or ICSE, and the school's textbooks." },
      { question: "Do you cover Indirapuram, Vaishali and Raj Nagar Extension?", answer: "Yes. Sessions are online, so every part of Ghaziabad is covered the same way." },
      { question: "Can a tutor visit our society in Ghaziabad?", answer: "No. Remedial One teaches online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can Class 12 sessions include CUET preparation?", answer: "Yes. Class 12 sessions can add CUET-UG domain-subject practice alongside the board syllabus." },
    ],
    keywords: {
      secondary: ["home tuition in ghaziabad", "home tutor in ghaziabad", "online tuition ghaziabad", "home tuition indirapuram", "cbse tuition ghaziabad"],
      related: [CBSE_LINK, STATE_LINK, C10, C12, { label: "Online tuition in Noida", href: "/online-tuition/noida" }],
    },
    sources: [
      { label: "UP Madhyamik Shiksha Parishad", url: "https://upmsp.edu.in/" },
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
    ],
  },

  bhubaneswar: {
    state: "Odisha",
    answer: {
      question: "How is school education organised in Bhubaneswar?",
      answer:
        "Odisha has two state boards. The Board of Secondary Education, Odisha (BSE Odisha), based in Cuttack, conducts the Class 10 exam, called the HSC (High School Certificate) or Matric. Classes 11 and 12 (\"+2\") are under the Council of Higher Secondary Education (CHSE), based in Bhubaneswar, in Science, Commerce, Arts and Vocational streams. Many Bhubaneswar schools are affiliated to CBSE or ICSE instead.",
    },
    facts: [
      { label: "Class 10 board", value: "Board of Secondary Education, Odisha (BSE Odisha), Cuttack: HSC / Matric exam" },
      { label: "Classes 11–12", value: "Council of Higher Secondary Education (CHSE), Bhubaneswar: +2 Science, Commerce, Arts and Vocational" },
      { label: "Exam season", value: "February–March; the 2026 HSC (Matric) exam ran from 19 February to 2 March" },
      { label: "Other boards", value: "CBSE and ICSE schools across Bhubaneswar and Cuttack" },
      { label: "Results", value: "Both boards publish results on orissaresults.nic.in" },
    ],
    examPath: ["BSE Odisha HSC or CBSE / ICSE Class 10", "CHSE +2 Science or CBSE / ISC Class 12", "JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Bhubaneswar students most often need",
      intro: "Odisha's split between a Class 10 board and a separate +2 council shapes what students need.",
      items: [
        { title: "HSC to CHSE +2", detail: "A new board, often a new institution, and a much harder science syllabus, all at once in Class 11." },
        { title: "Switching between the state system and CBSE", detail: "Different textbooks and paper style when moving between BSE/CHSE and CBSE." },
        { title: "Odia-medium to English terms", detail: "English science and maths vocabulary for students who studied in Odia medium." },
        { title: "+2 Science with JEE or NEET", detail: "Board and entrance preparation together, with the CHSE syllabus protected." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Bhubaneswar families",
      paragraphs: [
        "Bhubaneswar parents usually search for a home tutor first. A tutor good in both maths and science is hard to find near every neighbourhood, from Patia to Khandagiri. Online 1-to-1 sessions widen the choice and need no travel.",
        "Because Class 10 and Class 12 are run by different bodies in Odisha, the move into +2 is a bigger change than in most states. Sessions in Class 10 look ahead to the CHSE syllabus, and Class 11 sessions close the gaps that show up in the first term.",
        "Families in Cuttack and elsewhere in Odisha get the same sessions, since nothing depends on location.",
      ],
    },
    faqs: [
      { question: "Do you cover BSE Odisha and CHSE syllabuses?", answer: "Yes. Sessions follow the BSE Odisha HSC syllabus for Class 10 and the CHSE +2 syllabus for Classes 11 and 12, as well as CBSE and ICSE." },
      { question: "What is the difference between BSE Odisha and CHSE?", answer: "BSE Odisha conducts the Class 10 (HSC / Matric) exam. CHSE runs Classes 11 and 12, the +2 stage, and its Class 12 exam." },
      { question: "Is there a home tutor who visits in Bhubaneswar?", answer: "No. Remedial One teaches online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Do you teach students in Cuttack?", answer: "Yes. Classes are online, so Cuttack and every other town in Odisha are covered the same way." },
    ],
    keywords: {
      secondary: ["home tuition in bhubaneswar", "home tutor in bhubaneswar", "online tuition bhubaneswar", "chse tuition online", "home tuition cuttack"],
      related: [STATE_LINK, CBSE_LINK, C10, C12, { label: "Online tuition for Class 11", href: "/online-tuition/class-11" }],
    },
    sources: [
      { label: "Board of Secondary Education, Odisha", url: "https://bseodisha.ac.in/" },
      { label: "CHSE Odisha", url: "https://chseodisha.nic.in/" },
    ],
  },

  jabalpur: {
    state: "Madhya Pradesh",
    answer: {
      question: "Which boards do Jabalpur students study under?",
      answer:
        "Jabalpur students on the state board study under the Madhya Pradesh Board of Secondary Education (MPBSE), which conducts the High School exam in Class 10 and the Higher Secondary exam in Class 12, with main exams in February and supplementary exams in June. Many Jabalpur schools are affiliated to CBSE, and some to ICSE.",
    },
    facts: [
      { label: "State board", value: "Madhya Pradesh Board of Secondary Education (MPBSE), Bhopal" },
      { label: "Class 10 / 12 exams", value: "High School / Higher Secondary" },
      { label: "Exam season", value: "February; the 2027 Higher Secondary exams are scheduled from 17 February to 19 March" },
      { label: "Supplementary exams", value: "Held in June" },
      { label: "Other boards in Jabalpur", value: "CBSE and some ICSE schools" },
    ],
    examPath: ["MPBSE High School or CBSE Class 10", "MPBSE Higher Secondary or CBSE Class 12", "JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Jabalpur students most often need",
      intro: "Jabalpur students most often need depth in maths and science, and an early start to revision.",
      items: [
        { title: "Early revision for a February exam", detail: "MPBSE exams start in February, so revision has to begin before the winter break." },
        { title: "Maths and science depth", detail: "Class 9–12 maths, physics and chemistry with regular numericals, often the subjects hardest to find a local tutor for." },
        { title: "MPBSE to CBSE after Class 10", detail: "Different textbook order and paper style in Class 11." },
        { title: "Hindi-medium to English terms", detail: "English science and maths vocabulary for entrance exams and college." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Jabalpur families",
      paragraphs: [
        "Jabalpur parents usually search for a home tutor first. Experienced maths and science tutors are few, and the one you want may live across the city from Napier Town or Adhartal. Online 1-to-1 sessions widen the choice and remove the travel.",
        "Sessions start by confirming the board. MPBSE plans work back from the February exam date; CBSE plans follow the NCERT chapters and the current CBSE paper pattern.",
        "Mentors can teach in Hindi or English, so MPBSE students can learn in the language they write the exam in.",
      ],
    },
    faqs: [
      { question: "Do you cover the MP Board (MPBSE) syllabus in Jabalpur?", answer: "Yes. Sessions follow MPBSE High School and Higher Secondary textbooks, as well as CBSE and ICSE." },
      { question: "Which subjects can my child take?", answer: "Maths, science, English and social science up to Class 10, and physics, chemistry, maths, biology, computer science and English in Classes 11 and 12." },
      { question: "Will a tutor visit our home in Jabalpur?", answer: "No. Teaching is online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can my child be taught in Hindi?", answer: "Yes. Mentors can teach in Hindi, English or a mix." },
    ],
    keywords: {
      secondary: ["home tuition in jabalpur", "home tutor in jabalpur", "online tuition jabalpur", "mp board tuition jabalpur", "online tutor jabalpur"],
      related: [STATE_LINK, CBSE_LINK, C10, C12, { label: "Online tuition in Bhopal", href: "/online-tuition/bhopal" }],
    },
    sources: [
      { label: "MPBSE", url: "https://mpbse.nic.in/" },
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
    ],
  },

  raipur: {
    state: "Chhattisgarh",
    answer: {
      question: "Which boards do Raipur students study under?",
      answer:
        "Raipur students on the state board study under the Chhattisgarh Board of Secondary Education (CGBSE), which conducts the Class 10 and Class 12 board exams; a student needs at least 33% in each subject to pass. Many Raipur, Bhilai and Durg schools are affiliated to CBSE instead.",
    },
    facts: [
      { label: "State board", value: "Chhattisgarh Board of Secondary Education (CGBSE), Raipur" },
      { label: "Class 10 / 12 exams", value: "CGBSE High School and Higher Secondary board exams" },
      { label: "Pass mark", value: "33% in each subject" },
      { label: "Results", value: "Published on cgbse.nic.in and DigiLocker; the 2026 results came out on 29 April" },
      { label: "Other boards", value: "CBSE schools across Raipur, Bhilai and Durg" },
    ],
    examPath: ["CGBSE or CBSE Class 10", "CGBSE or CBSE Class 12", "JEE Main / NEET-UG"],
    localGaps: {
      heading: "What Raipur students most often need",
      intro: "Raipur's CGBSE and CBSE mix shapes what students need.",
      items: [
        { title: "CGBSE to CBSE after Class 10", detail: "Different textbook order and paper style in Class 11." },
        { title: "Maths and science depth", detail: "Class 9–12 maths, physics and chemistry with regular numericals." },
        { title: "Hindi-medium to English terms", detail: "English science and maths vocabulary for entrance exams and college." },
        { title: "Class 12 with JEE or NEET", detail: "Board and entrance preparation together, with the board syllabus protected." },
      ],
    },
    guide: {
      heading: "A home tutor alternative for Raipur families",
      paragraphs: [
        "Raipur parents usually search for a home tutor first. A good maths or science tutor who can reach Shankar Nagar, Telibandha or Mowa every week is hard to find. Online 1-to-1 sessions widen the choice and need no travel.",
        "Sessions start by confirming the board: CGBSE students follow their own textbooks, and CBSE students follow the NCERT chapters and the current paper pattern.",
        "Families in Bhilai, Durg and Naya Raipur get the same sessions as those in Raipur city.",
      ],
    },
    faqs: [
      { question: "Do you cover the Chhattisgarh Board (CGBSE) syllabus?", answer: "Yes. Sessions follow CGBSE Class 10 and Class 12 textbooks, as well as CBSE and ICSE." },
      { question: "Do you teach students in Bhilai and Durg?", answer: "Yes. Sessions are online, so Bhilai, Durg, Naya Raipur and the rest of Chhattisgarh are covered the same way." },
      { question: "Does a tutor visit the house in Raipur?", answer: "No. Remedial One teaches online only, with no home visits. It is still one student and one mentor, live, with a shared whiteboard." },
      { question: "Can my child be taught in Hindi?", answer: "Yes. Mentors can teach in Hindi, English or a mix." },
    ],
    keywords: {
      secondary: ["home tuition in raipur", "home tutor in raipur", "online tuition raipur", "cgbse tuition online", "home tutor in bhilai"],
      related: [STATE_LINK, CBSE_LINK, C10, C12, { label: "Online maths tuition", href: "/online-tuition/maths" }],
    },
    sources: [
      { label: "CGBSE", url: "https://cgbse.nic.in/" },
      { label: "CBSE", url: "https://www.cbse.gov.in/" },
    ],
  },
};
