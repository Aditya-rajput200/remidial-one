// Verified curriculum data: the single source of truth for every syllabus
// table, weightage chart and "what's in the exam" block on the tuition pages.
//
// Every number in this file is copied from CBSE's own 2026-27 curriculum
// documents (cbseacademic.nic.in → Curriculum 2026-27), read on 2026-11-27.
// Chapter titles are NCERT textbook chapter names as listed in those documents.
// Nothing here is estimated or taken from third-party "expected weightage"
// sites. If CBSE revises a document, update the entry AND its `verified` date,
// and the charts and syllabus sections update on their own.
//
// ICSE / IGCSE / IB / State boards publish their syllabi differently, so their
// facts live in lib/content/boardFacts.ts as structure, not unit marks.

export type SubjectKey =
  | "maths"
  | "science"
  | "physics"
  | "chemistry"
  | "biology"
  | "english"
  | "social-science"
  | "computer-science";

export type CurriculumUnit = {
  name: string;
  /** Marks for this unit in the theory paper. Undefined when CBSE groups units. */
  marks?: number;
  chapters: string[];
};

/** A weightage bar. CBSE sometimes gives one combined mark to a group of units. */
export type WeightageGroup = { label: string; marks: number };

export type CurriculumEntry = {
  subject: SubjectKey;
  subjectName: string;
  classN: number;
  board: "CBSE";
  session: string;
  /** Theory (board / annual) paper maximum marks. */
  theory: number;
  /** Internal assessment or practical marks. */
  internal: number;
  internalLabel: string;
  units: CurriculumUnit[];
  /** Weightage as CBSE prints it — per unit, or per group of units. */
  weightage: WeightageGroup[];
  /** Short factual note shown under the chart. */
  note?: string;
  sourceUrl: string;
  verified: string;
};

const BASE = "https://cbseacademic.nic.in/web_material/CurriculumMain27";
const VERIFIED = "2026-11-27";
export const CURRICULUM_SESSION = "2026-27";
export const CURRICULUM_INDEX_URL = "https://cbseacademic.nic.in/curriculum_2027.html";

function perUnit(units: CurriculumUnit[]): WeightageGroup[] {
  return units.map((u) => ({ label: u.name, marks: u.marks ?? 0 }));
}

// --- Class 9 (restructured for 2026-27: new NCERT books, new unit groupings) ----
const MATHS_9_UNITS: CurriculumUnit[] = [
  { name: "Number System", marks: 7, chapters: ["Number System"] },
  {
    name: "Algebra",
    marks: 20,
    chapters: ["Introduction to Polynomials", "Sequences and Progressions", "Exploring Algebraic Identities", "Linear Equations in Two Variables"],
  },
  { name: "Coordinate Geometry", marks: 4, chapters: ["Coordinate Geometry"] },
  {
    name: "Geometry",
    marks: 25,
    chapters: [
      "Introduction to Euclid's Geometry: Axioms and Postulates",
      "Lines and Angles",
      "Triangles: Congruence Theorems",
      "4-gons (Quadrilaterals)",
      "Circles",
    ],
  },
  { name: "Mensuration", marks: 14, chapters: ["Area and Perimeter", "Surface Area and Volume"] },
  { name: "Statistics and Probability", marks: 10, chapters: ["Statistics", "Introduction to Probability"] },
];

const SCIENCE_9_UNITS: CurriculumUnit[] = [
  { name: "World of Living", marks: 27, chapters: ["Cell", "Tissues", "Reproduction", "Diversity"] },
  { name: "Matter: Its Nature and Behaviour", marks: 25, chapters: ["Exploring Mixtures and their Separation", "Structure of an Atom", "Atoms and Molecules"] },
  { name: "Motion, Force, Work and Sound", marks: 23, chapters: ["Motion", "Force and Laws of Motion", "Work, Energy and Simple Machines", "Sound"] },
  { name: "Earth as a System", marks: 5, chapters: ["Earth as a System: Energy, Matter and Life"] },
];

// --- Class 10 -----------------------------------------------------------------
const MATHS_10_UNITS: CurriculumUnit[] = [
  { name: "Number Systems", marks: 6, chapters: ["Real Numbers"] },
  { name: "Algebra", marks: 20, chapters: ["Polynomials", "Pair of Linear Equations in Two Variables", "Quadratic Equations", "Arithmetic Progressions"] },
  { name: "Coordinate Geometry", marks: 6, chapters: ["Coordinate Geometry"] },
  { name: "Geometry", marks: 15, chapters: ["Triangles", "Circles"] },
  { name: "Trigonometry", marks: 12, chapters: ["Introduction to Trigonometry", "Some Applications of Trigonometry"] },
  { name: "Mensuration", marks: 10, chapters: ["Areas Related to Circles", "Surface Areas and Volumes"] },
  { name: "Statistics and Probability", marks: 11, chapters: ["Statistics", "Probability"] },
];

const SCIENCE_10_UNITS: CurriculumUnit[] = [
  {
    name: "Chemical Substances: Nature and Behaviour",
    marks: 25,
    chapters: ["Chemical Reactions and Equations", "Acids, Bases and Salts", "Metals and Non-metals", "Carbon and its Compounds"],
  },
  { name: "World of Living", marks: 25, chapters: ["Life Processes", "Control and Coordination", "How do Organisms Reproduce?", "Heredity"] },
  { name: "Natural Phenomena", marks: 12, chapters: ["Light: Reflection and Refraction", "The Human Eye and the Colourful World"] },
  { name: "Effects of Current", marks: 13, chapters: ["Electricity", "Magnetic Effects of Electric Current"] },
  { name: "Natural Resources", marks: 5, chapters: ["Our Environment"] },
];

const ENGLISH_10_UNITS: CurriculumUnit[] = [
  { name: "Reading Skills", marks: 20, chapters: ["Discursive unseen passage", "Case-based unseen passage"] },
  { name: "Writing Skills and Grammar", marks: 20, chapters: ["Grammar in context", "Formal letter", "Analytical paragraph on a map, chart or graph"] },
  { name: "Language through Literature", marks: 40, chapters: ["Reference to the context", "Short and long answers from First Flight and Footprints without Feet"] },
];

const SST_10_UNITS: CurriculumUnit[] = [
  {
    name: "History",
    marks: 20,
    chapters: ["The Rise of Nationalism in Europe", "Nationalism in India", "The Making of a Global World", "Print Culture and the Modern World"],
  },
  {
    name: "Geography",
    marks: 20,
    chapters: [
      "Resources and Development",
      "Forest and Wildlife Resources",
      "Water Resources",
      "Agriculture",
      "Minerals and Energy Resources",
      "Manufacturing Industries",
      "Lifelines of National Economy",
    ],
  },
  { name: "Political Science", marks: 20, chapters: ["Power-sharing", "Federalism", "Gender, Religion and Caste", "Political Parties", "Outcomes of Democracy"] },
  { name: "Economics", marks: 20, chapters: ["Development", "Sectors of the Indian Economy", "Money and Credit", "Globalisation and the Indian Economy"] },
];

// --- Class 11 -----------------------------------------------------------------
const PHYSICS_11_UNITS: CurriculumUnit[] = [
  { name: "Physical World and Measurement", chapters: ["Units and Measurements"] },
  { name: "Kinematics", chapters: ["Motion in a Straight Line", "Motion in a Plane"] },
  { name: "Laws of Motion", chapters: ["Laws of Motion"] },
  { name: "Work, Energy and Power", chapters: ["Work, Energy and Power"] },
  { name: "Motion of System of Particles and Rigid Body", chapters: ["System of Particles and Rotational Motion"] },
  { name: "Gravitation", chapters: ["Gravitation"] },
  { name: "Properties of Bulk Matter", chapters: ["Mechanical Properties of Solids", "Mechanical Properties of Fluids", "Thermal Properties of Matter"] },
  { name: "Thermodynamics", chapters: ["Thermodynamics"] },
  { name: "Behaviour of Perfect Gases and Kinetic Theory", chapters: ["Kinetic Theory"] },
  { name: "Oscillations and Waves", chapters: ["Oscillations", "Waves"] },
];

const CHEMISTRY_11_UNITS: CurriculumUnit[] = [
  { name: "Some Basic Concepts of Chemistry", marks: 7, chapters: ["Some Basic Concepts of Chemistry"] },
  { name: "Structure of Atom", marks: 9, chapters: ["Structure of Atom"] },
  { name: "Classification of Elements and Periodicity", marks: 6, chapters: ["Classification of Elements and Periodicity in Properties"] },
  { name: "Chemical Bonding and Molecular Structure", marks: 7, chapters: ["Chemical Bonding and Molecular Structure"] },
  { name: "Chemical Thermodynamics", marks: 9, chapters: ["Chemical Thermodynamics"] },
  { name: "Equilibrium", marks: 7, chapters: ["Equilibrium"] },
  { name: "Redox Reactions", marks: 4, chapters: ["Redox Reactions"] },
  { name: "Organic Chemistry: Basic Principles and Techniques", marks: 11, chapters: ["Organic Chemistry: Some Basic Principles and Techniques"] },
  { name: "Hydrocarbons", marks: 10, chapters: ["Hydrocarbons"] },
];

const BIOLOGY_11_UNITS: CurriculumUnit[] = [
  { name: "Diversity of Living Organisms", marks: 15, chapters: ["The Living World", "Biological Classification", "Plant Kingdom", "Animal Kingdom"] },
  {
    name: "Structural Organisation in Plants and Animals",
    marks: 10,
    chapters: ["Morphology of Flowering Plants", "Anatomy of Flowering Plants", "Structural Organisation in Animals"],
  },
  { name: "Cell: Structure and Function", marks: 15, chapters: ["Cell: The Unit of Life", "Biomolecules", "Cell Cycle and Cell Division"] },
  { name: "Plant Physiology", marks: 12, chapters: ["Photosynthesis in Higher Plants", "Respiration in Plants", "Plant Growth and Development"] },
  {
    name: "Human Physiology",
    marks: 18,
    chapters: [
      "Breathing and Exchange of Gases",
      "Body Fluids and Circulation",
      "Excretory Products and their Elimination",
      "Locomotion and Movement",
      "Neural Control and Coordination",
      "Chemical Coordination and Integration",
    ],
  },
];

const MATHS_11_UNITS: CurriculumUnit[] = [
  { name: "Sets and Functions", marks: 23, chapters: ["Sets", "Relations and Functions", "Trigonometric Functions"] },
  {
    name: "Algebra",
    marks: 25,
    chapters: ["Complex Numbers and Quadratic Equations", "Linear Inequalities", "Permutations and Combinations", "Binomial Theorem", "Sequences and Series"],
  },
  { name: "Coordinate Geometry", marks: 12, chapters: ["Straight Lines", "Conic Sections", "Introduction to Three-dimensional Geometry"] },
  { name: "Calculus", marks: 8, chapters: ["Limits and Derivatives"] },
  { name: "Statistics and Probability", marks: 12, chapters: ["Statistics", "Probability"] },
];

const CS_11_UNITS: CurriculumUnit[] = [
  { name: "Computer Systems and Organisation", marks: 10, chapters: ["Computer systems, number systems and Boolean logic"] },
  { name: "Computational Thinking and Programming 1", marks: 45, chapters: ["Problem solving", "Python fundamentals, flow of control, strings, lists, tuples and dictionaries"] },
  { name: "Society, Law and Ethics", marks: 15, chapters: ["Digital footprints, cyber safety, IT Act and intellectual property"] },
];

// --- Class 12 -----------------------------------------------------------------
const PHYSICS_12_UNITS: CurriculumUnit[] = [
  { name: "Electrostatics", chapters: ["Electric Charges and Fields", "Electrostatic Potential and Capacitance"] },
  { name: "Current Electricity", chapters: ["Current Electricity"] },
  { name: "Magnetic Effects of Current and Magnetism", chapters: ["Moving Charges and Magnetism", "Magnetism and Matter"] },
  { name: "Electromagnetic Induction and Alternating Currents", chapters: ["Electromagnetic Induction", "Alternating Current"] },
  { name: "Electromagnetic Waves", chapters: ["Electromagnetic Waves"] },
  { name: "Optics", chapters: ["Ray Optics and Optical Instruments", "Wave Optics"] },
  { name: "Dual Nature of Radiation and Matter", chapters: ["Dual Nature of Radiation and Matter"] },
  { name: "Atoms and Nuclei", chapters: ["Atoms", "Nuclei"] },
  { name: "Electronic Devices", chapters: ["Semiconductor Electronics: Materials, Devices and Simple Circuits"] },
];

const CHEMISTRY_12_UNITS: CurriculumUnit[] = [
  { name: "Solutions", marks: 7, chapters: ["Solutions"] },
  { name: "Electrochemistry", marks: 9, chapters: ["Electrochemistry"] },
  { name: "Chemical Kinetics", marks: 7, chapters: ["Chemical Kinetics"] },
  { name: "d- and f-Block Elements", marks: 7, chapters: ["The d- and f-Block Elements"] },
  { name: "Coordination Compounds", marks: 7, chapters: ["Coordination Compounds"] },
  { name: "Haloalkanes and Haloarenes", marks: 6, chapters: ["Haloalkanes and Haloarenes"] },
  { name: "Alcohols, Phenols and Ethers", marks: 6, chapters: ["Alcohols, Phenols and Ethers"] },
  { name: "Aldehydes, Ketones and Carboxylic Acids", marks: 8, chapters: ["Aldehydes, Ketones and Carboxylic Acids"] },
  { name: "Amines", marks: 6, chapters: ["Amines"] },
  { name: "Biomolecules", marks: 7, chapters: ["Biomolecules"] },
];

const BIOLOGY_12_UNITS: CurriculumUnit[] = [
  { name: "Reproduction", marks: 16, chapters: ["Sexual Reproduction in Flowering Plants", "Human Reproduction", "Reproductive Health"] },
  { name: "Genetics and Evolution", marks: 20, chapters: ["Principles of Inheritance and Variation", "Molecular Basis of Inheritance", "Evolution"] },
  { name: "Biology and Human Welfare", marks: 12, chapters: ["Human Health and Disease", "Microbes in Human Welfare"] },
  { name: "Biotechnology and its Applications", marks: 12, chapters: ["Biotechnology: Principles and Processes", "Biotechnology and its Applications"] },
  { name: "Ecology and Environment", marks: 10, chapters: ["Organisms and Populations", "Ecosystem", "Biodiversity and its Conservation"] },
];

const MATHS_12_UNITS: CurriculumUnit[] = [
  { name: "Relations and Functions", marks: 8, chapters: ["Relations and Functions", "Inverse Trigonometric Functions"] },
  { name: "Algebra", marks: 10, chapters: ["Matrices", "Determinants"] },
  {
    name: "Calculus",
    marks: 35,
    chapters: [
      "Continuity and Differentiability",
      "Application of Derivatives",
      "Integrals",
      "Application of Integrals",
      "Differential Equations",
    ],
  },
  { name: "Vectors and Three-dimensional Geometry", marks: 14, chapters: ["Vector Algebra", "Three Dimensional Geometry"] },
  { name: "Linear Programming", marks: 5, chapters: ["Linear Programming"] },
  { name: "Probability", marks: 8, chapters: ["Probability"] },
];

const CS_12_UNITS: CurriculumUnit[] = [
  { name: "Computational Thinking and Programming 2", marks: 40, chapters: ["Python revision, functions, exception handling, file handling, stacks"] },
  { name: "Computer Networks", marks: 10, chapters: ["Network types, devices, topologies, protocols and web basics"] },
  { name: "Database Management", marks: 20, chapters: ["Relational databases, SQL and Python–SQL connectivity"] },
];

export const curriculum: CurriculumEntry[] = [
  {
    subject: "maths",
    subjectName: "Mathematics",
    classN: 9,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 80,
    internal: 20,
    internalLabel: "Internal assessment",
    units: MATHS_9_UNITS,
    weightage: perUnit(MATHS_9_UNITS),
    note: "Class 9 Mathematics was redesigned for 2026-27 with new chapters such as Sequences and Progressions and Introduction to Probability. CBSE also offers an optional Mathematics at Advanced Level course for Class 9.",
    sourceUrl: `${BASE}/SecPart1/Maths_SecP1IX_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "science",
    subjectName: "Science",
    classN: 9,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 80,
    internal: 20,
    internalLabel: "Internal assessment",
    units: SCIENCE_9_UNITS,
    weightage: perUnit(SCIENCE_9_UNITS),
    note: "Class 9 Science was regrouped for 2026-27 into four themes, including a new Earth as a System chapter. CBSE also offers an optional Science at Advanced Level course for Class 9.",
    sourceUrl: `${BASE}/SecPart1/ScienceSt_SecP1_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "maths",
    subjectName: "Mathematics",
    classN: 10,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 80,
    internal: 20,
    internalLabel: "Internal assessment",
    units: MATHS_10_UNITS,
    weightage: perUnit(MATHS_10_UNITS),
    note: "Algebra and Geometry together carry 35 of the 80 theory marks, so gaps in those two units cost the most.",
    sourceUrl: `${BASE}/SecPart1/Maths_SecP1X_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "science",
    subjectName: "Science",
    classN: 10,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 80,
    internal: 20,
    internalLabel: "Internal assessment",
    units: SCIENCE_10_UNITS,
    weightage: perUnit(SCIENCE_10_UNITS),
    note: "Chemistry (Chemical Substances) and Biology (World of Living) carry 25 marks each, which is 50 of the 80 theory marks.",
    sourceUrl: `${BASE}/SecPart1/Science_SecP1_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "english",
    subjectName: "English Language and Literature",
    classN: 10,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 80,
    internal: 20,
    internalLabel: "Internal assessment",
    units: ENGLISH_10_UNITS,
    weightage: perUnit(ENGLISH_10_UNITS),
    note: "Literature is half the paper (40 of 80 marks), so answer-writing practice matters as much as reading the texts.",
    sourceUrl: `${BASE}/SecPart1/English_LL_SecP1_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "social-science",
    subjectName: "Social Science",
    classN: 10,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 80,
    internal: 20,
    internalLabel: "Internal assessment",
    units: SST_10_UNITS,
    weightage: perUnit(SST_10_UNITS),
    note: "The four disciplines carry 20 marks each. History and Geography include map-pointing marks (History 18+2, Geography 17+3).",
    sourceUrl: `${BASE}/SecPart1/SocialScience_SecP1X_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "physics",
    subjectName: "Physics",
    classN: 11,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 70,
    internal: 30,
    internalLabel: "Practicals",
    units: PHYSICS_11_UNITS,
    weightage: [
      { label: "Measurement, Kinematics, Laws of Motion", marks: 23 },
      { label: "Work–Energy, Rotation, Gravitation", marks: 17 },
      { label: "Bulk Matter, Thermodynamics, Kinetic Theory", marks: 20 },
      { label: "Oscillations and Waves", marks: 10 },
    ],
    note: "CBSE gives one combined mark to each group of units. Mechanics (the first two groups) carries 40 of the 70 theory marks.",
    sourceUrl: `${BASE}/SecPart2/Physics_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "chemistry",
    subjectName: "Chemistry",
    classN: 11,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 70,
    internal: 30,
    internalLabel: "Practicals",
    units: CHEMISTRY_11_UNITS,
    weightage: perUnit(CHEMISTRY_11_UNITS),
    note: "Organic Chemistry: Basic Principles (11) and Hydrocarbons (10) are the two heaviest units, and both lay the groundwork for Class 12 organic chemistry.",
    sourceUrl: `${BASE}/SecPart2/Chemistry_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "biology",
    subjectName: "Biology",
    classN: 11,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 70,
    internal: 30,
    internalLabel: "Practicals",
    units: BIOLOGY_11_UNITS,
    weightage: perUnit(BIOLOGY_11_UNITS),
    note: "Human Physiology is the single largest unit at 18 of the 70 theory marks.",
    sourceUrl: `${BASE}/SecPart2/Biology_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "maths",
    subjectName: "Mathematics",
    classN: 11,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 80,
    internal: 20,
    internalLabel: "Internal assessment",
    units: MATHS_11_UNITS,
    weightage: perUnit(MATHS_11_UNITS),
    note: "Sets and Functions plus Algebra carry 48 of the 80 marks. CBSE notes there is no chapter-wise weightage within a unit, so every chapter has to be covered.",
    sourceUrl: `${BASE}/SecPart2/Maths_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "computer-science",
    subjectName: "Computer Science",
    classN: 11,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 70,
    internal: 30,
    internalLabel: "Practicals",
    units: CS_11_UNITS,
    weightage: perUnit(CS_11_UNITS),
    note: "Python programming (Computational Thinking and Programming 1) carries 45 of the 70 theory marks.",
    sourceUrl: `${BASE}/SecPart2/Computer_Science_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "physics",
    subjectName: "Physics",
    classN: 12,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 70,
    internal: 30,
    internalLabel: "Practicals",
    units: PHYSICS_12_UNITS,
    weightage: [
      { label: "Electrostatics + Current Electricity", marks: 16 },
      { label: "Magnetism + EMI and AC", marks: 17 },
      { label: "EM Waves + Optics", marks: 18 },
      { label: "Dual Nature + Atoms and Nuclei", marks: 12 },
      { label: "Electronic Devices", marks: 7 },
    ],
    note: "CBSE gives one combined mark to each group of units. Electricity and magnetism (the first two groups) carry 33 of the 70 theory marks.",
    sourceUrl: `${BASE}/SecPart2/Physics_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "chemistry",
    subjectName: "Chemistry",
    classN: 12,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 70,
    internal: 30,
    internalLabel: "Practicals",
    units: CHEMISTRY_12_UNITS,
    weightage: perUnit(CHEMISTRY_12_UNITS),
    note: "The five organic units (Haloalkanes through Biomolecules) carry 33 of the 70 theory marks.",
    sourceUrl: `${BASE}/SecPart2/Chemistry_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "biology",
    subjectName: "Biology",
    classN: 12,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 70,
    internal: 30,
    internalLabel: "Practicals",
    units: BIOLOGY_12_UNITS,
    weightage: perUnit(BIOLOGY_12_UNITS),
    note: "Genetics and Evolution is the heaviest unit at 20 of the 70 theory marks.",
    sourceUrl: `${BASE}/SecPart2/Biology_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "maths",
    subjectName: "Mathematics",
    classN: 12,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 80,
    internal: 20,
    internalLabel: "Internal assessment",
    units: MATHS_12_UNITS,
    weightage: perUnit(MATHS_12_UNITS),
    note: "Calculus alone carries 35 of the 80 theory marks, so a gap in differentiation or integration costs more than any other unit.",
    sourceUrl: `${BASE}/SecPart2/Maths_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
  {
    subject: "computer-science",
    subjectName: "Computer Science",
    classN: 12,
    board: "CBSE",
    session: CURRICULUM_SESSION,
    theory: 70,
    internal: 30,
    internalLabel: "Practicals",
    units: CS_12_UNITS,
    weightage: perUnit(CS_12_UNITS),
    note: "Programming (40) and Database Management with SQL (20) carry 60 of the 70 theory marks.",
    sourceUrl: `${BASE}/SecPart2/Computer_Science_SecP2_2026-27.pdf`,
    verified: VERIFIED,
  },
];

export function curriculumFor(subject: SubjectKey, classN: number): CurriculumEntry | undefined {
  return curriculum.find((c) => c.subject === subject && c.classN === classN);
}

export function curriculumForSubject(subject: SubjectKey): CurriculumEntry[] {
  return curriculum.filter((c) => c.subject === subject).sort((a, b) => a.classN - b.classN);
}

export function curriculumForClass(classN: number): CurriculumEntry[] {
  return curriculum.filter((c) => c.classN === classN);
}

/** Sanity check used by tests: CBSE weightage groups must add up to the theory paper. */
export function weightageTotal(entry: CurriculumEntry): number {
  return entry.weightage.reduce((sum, w) => sum + w.marks, 0);
}
