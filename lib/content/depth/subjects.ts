import type { DepthContent } from "@/lib/content/depth/types";
import { CURRICULUM_INDEX_URL } from "@/lib/content/curriculum";

// Deep content for the eight /online-tuition/{subject} pages.

export const subjectDepth: Record<string, DepthContent> = {
  maths: {
    answer: {
      question: "What does online maths tuition actually fix?",
      answer:
        "Good online maths tuition fixes the specific topic where a student's method breaks, not maths in general. That is usually a foundation topic from an earlier class, such as fractions, negative numbers or algebraic manipulation, that later chapters quietly depend on. A 1-to-1 maths tutor finds that topic with an assessment, rebuilds it, and then returns to the current chapter.",
    },
    charts: [["maths", 10], ["maths", 12]],
    syllabus: {
      heading: "What the maths syllabus covers, class by class",
      intro:
        "Maths is the most cumulative subject a student takes. Each class adds a layer that assumes the one before it is solid. The CBSE marks tables below show where the board paper puts its weight in Class 10 and Class 12, the two years that end in board exams.",
      areas: [
        {
          heading: "Classes 3–8: number sense and early algebra",
          items: [
            "Fractions, decimals and percentages, including converting between them",
            "Integers and the rules for negative numbers",
            "Ratio, proportion and unitary method word problems",
            "Introduction to algebra: variables, expressions and simple equations",
            "Perimeter, area and the basics of geometry and data handling",
          ],
        },
        {
          heading: "Classes 9–10: algebra, geometry and trigonometry",
          items: [
            "Polynomials, linear equations in two variables and quadratic equations",
            "Arithmetic progressions, and in the new Class 9 book, sequences and progressions",
            "Euclid's geometry, triangles, quadrilaterals and circles",
            "Coordinate geometry, trigonometric ratios and heights and distances",
            "Mensuration, statistics and probability",
          ],
        },
        {
          heading: "Classes 11–12: functions and calculus",
          items: [
            "Sets, relations and functions, and trigonometric functions",
            "Complex numbers, permutations and combinations, binomial theorem, sequences and series",
            "Straight lines, conic sections and three-dimensional geometry",
            "Limits, derivatives, integrals and differential equations",
            "Matrices, determinants, vectors, linear programming and probability",
          ],
        },
      ],
    },
    ladder: {
      title: "How maths topics depend on each other",
      caption: "A gap low on this ladder shows up as mistakes higher up. That's why our assessment checks the earlier topics too.",
      rungs: [
        "Number sense: fractions, negatives, ratios",
        "Algebraic manipulation: expanding, factorising, solving",
        "Equations and graphs: linear and quadratic",
        "Trigonometry and coordinate geometry",
        "Functions and limits",
        "Differentiation and integration",
      ],
    },
    gaps: {
      heading: "Common maths learning gaps a tutor looks for",
      intro:
        "These are the misconceptions maths teachers see again and again. A student rarely has all of them. The assessment shows which ones are actually present.",
      items: [
        { title: "Sign errors with negative numbers", detail: "Subtracting a negative, or squaring a negative inside brackets, goes wrong. Algebra and trigonometry answers then fail for reasons that have nothing to do with the chapter." },
        { title: "Fractions treated as two separate numbers", detail: "Adding numerators and denominators separately, or being unable to simplify algebraic fractions, usually traces back to Class 5–6 fraction work." },
        { title: "Memorised steps without the reason", detail: "A student can solve the textbook pattern but freezes when the question is rephrased. That is common in the competency-based questions CBSE now sets." },
        { title: "Weak factorisation", detail: "Slow or unreliable factorising makes quadratic equations, polynomials and later calculus far harder than they need to be." },
        { title: "Geometry proofs without a plan", detail: "Knowing the theorems but not how to choose which one to apply, or how to set out a proof the way the marking scheme expects." },
        { title: "Word problems that never become equations", detail: "The maths is fine once written down, but turning a paragraph into an equation is the real gap." },
      ],
    },
    approach: {
      heading: "How a 1-to-1 maths tutor works through it",
      intro: "Every student's plan is different, but the order of work stays the same.",
      steps: [
        { title: "Diagnose", description: "A topic-level assessment covers the current class and the prerequisite topics beneath it." },
        { title: "Rebuild the foundation", description: "The tutor goes back to the lowest weak topic first, because fixing it makes the later work easier." },
        { title: "Return to the chapter", description: "Back to the current chapter, with worked examples chosen for exactly the step that was going wrong." },
        { title: "Mixed practice and re-check", description: "Questions from several topics together, then a re-assessment to confirm the gap has closed." },
      ],
    },
    examFacts: {
      heading: "Maths exam facts worth knowing",
      facts: [
        { label: "CBSE Class 10 paper", value: "80 marks theory + 20 marks internal assessment. Offered as Mathematics Standard (041) or Mathematics Basic (241)." },
        { label: "CBSE Class 12 paper", value: "80 marks theory + 20 marks internal assessment, with Calculus alone carrying 35 marks." },
        { label: "New for 2026-27", value: "Class 9 Mathematics has new chapters, and CBSE offers an optional Mathematics at Advanced Level course for Class 9." },
      ],
      sourceUrl: CURRICULUM_INDEX_URL,
      sourceLabel: "CBSE Curriculum 2026-27",
    },
    guide: {
      heading: "When to get a maths tutor, and what to ask",
      paragraphs: [
        "The right time is usually earlier than parents expect. Falling marks in Class 9 or Class 11 are often the first sign of a gap left from Class 7 or Class 10. By the time a board year starts, there is less room to go back. If homework takes much longer than it used to, or your child can follow a solved example but not start a fresh question, it's worth an assessment.",
        "When you compare maths tutors, ask how they decide what to teach first. A tutor who starts on page one of the current chapter is re-teaching. One who first checks fractions, algebra and the earlier topics the chapter depends on is doing remedial work. Ask too whether you'll see progress by topic, not just a monthly mark.",
      ],
    },
    faqs: [
      { question: "How long does it take to fix a maths learning gap?", answer: "It depends on how far down the gap goes. A single weak topic, such as factorisation, can often be rebuilt in a few focused sessions. A foundation gap stretching back several classes takes longer, because each layer has to be re-secured in order. The assessment gives a realistic plan before you commit." },
      { question: "Can online maths tuition help with board exam preparation?", answer: "Yes. For Class 10 and Class 12, sessions combine closing gaps with board-style practice, and the CBSE unit weightage decides where revision time goes. In Class 12, for example, Calculus is 35 of the 80 theory marks." },
      { question: "Is maths tuition only for students who are struggling?", answer: "No. Strong students use 1-to-1 maths tuition to move faster than their class, prepare for competitive exams, or take on the optional advanced-level course CBSE now offers in Class 9." },
    ],
    keywords: {
      secondary: ["online maths tutor", "maths tuition classes", "1 to 1 maths tutor", "maths home tuition online", "maths remedial classes"],
      related: [
        { label: "Class 10 online tuition", href: "/online-tuition/class-10" },
        { label: "Class 12 online tuition", href: "/online-tuition/class-12" },
        { label: "CBSE online tuition", href: "/online-tuition/cbse" },
        { label: "Squares 1 to 30 (free table)", href: "/learn/maths/squares-1-to-30" },
        { label: "Prime numbers 1 to 100", href: "/learn/maths/prime-numbers-1-to-100" },
        { label: "Remedial classes for falling-behind students", href: "/remedial-classes" },
      ],
    },
  },

  physics: {
    answer: {
      question: "What makes physics tuition work?",
      answer:
        "Physics tuition works when it rebuilds intuition, not when it re-lists formulas. Most physics difficulties come from one of three places: a misconception about the concept, such as thinking force is needed to keep something moving; a weak maths tool like vectors, graphs or calculus; or not knowing how to turn a numerical into a diagram and an equation. A 1-to-1 tutor finds which one it is and fixes that.",
    },
    charts: [["physics", 11], ["physics", 12]],
    syllabus: {
      heading: "The physics syllabus for Classes 11 and 12",
      intro:
        "Senior-secondary physics is examined in a 70-mark theory paper, with 30 marks for practicals. CBSE assigns marks to groups of units rather than to single chapters, as the charts show. In Classes 9 and 10, physics is part of Science: motion, force, work and energy, sound, light and electricity.",
    },
    ladder: {
      title: "What physics problem-solving rests on",
      caption: "When numericals keep going wrong, the cause is usually one of the lower rungs.",
      rungs: [
        "Units, dimensions and significant figures",
        "Vectors and graph reading",
        "Kinematics and free-body diagrams",
        "Newton's laws, work and energy",
        "Fields: gravitation, electrostatics, magnetism",
        "Modern physics and optics",
      ],
    },
    gaps: {
      heading: "Physics learning gaps we see most often",
      intro: "These are known misconceptions in physics teaching. The assessment shows which apply to your child.",
      items: [
        { title: "Force needed to keep motion going", detail: "The everyday intuition that a moving object needs a constant push contradicts Newton's first law. It quietly breaks a lot of mechanics." },
        { title: "Velocity and acceleration confused", detail: "Treating zero velocity as zero acceleration, for example at the top of a throw, leads to wrong signs and wrong graphs." },
        { title: "No free-body diagram", detail: "Jumping straight to an equation without drawing the forces is the single most common reason a mechanics numerical fails." },
        { title: "Vectors added like ordinary numbers", detail: "Missing direction, components or the angle between vectors spoils projectile, circular-motion and field questions." },
        { title: "Current 'used up' in a circuit", detail: "Thinking current is consumed by resistors, rather than understanding potential difference, makes series and parallel circuits feel arbitrary." },
        { title: "Formula hunting", detail: "Searching a formula sheet for something that fits the given variables, instead of reasoning from the principle. It works until the question changes shape." },
      ],
    },
    approach: {
      heading: "How a 1-to-1 physics session runs",
      intro: "Physics sessions move between concept, diagram and calculation until all three agree.",
      steps: [
        { title: "Find the broken idea", description: "Short conceptual questions show whether the gap is the physics, the maths or the setup." },
        { title: "Re-derive, don't re-state", description: "Key results are built up from first principles, so the student knows where each formula comes from and when it applies." },
        { title: "Diagram first", description: "Every numerical starts with a sketch or free-body diagram until it becomes habit." },
        { title: "Board and entrance practice", description: "Once the concepts are secure, practice moves to board-style and competitive-exam questions." },
      ],
    },
    examFacts: {
      heading: "Physics exam facts",
      facts: [
        { label: "Theory paper (Classes 11 and 12)", value: "70 marks, 3 hours" },
        { label: "Practical examination", value: "30 marks: experiments, practical record, activity, investigatory project and viva" },
        { label: "Heaviest Class 12 group", value: "Electromagnetic Waves + Optics, 18 marks" },
        { label: "Heaviest Class 11 group", value: "Measurement, Kinematics and Laws of Motion, 23 marks" },
      ],
      sourceUrl: "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Physics_SecP2_2026-27.pdf",
      sourceLabel: "CBSE Physics curriculum 2026-27",
    },
    guide: {
      heading: "Signs your child needs physics help",
      paragraphs: [
        "Physics difficulty often looks like a maths problem, and sometimes it is. If your child can explain a concept but loses marks on numericals, the gap may be in vectors, graphs or calculus, which a physics tutor can fix alongside the physics. If they can do the numericals in the textbook but not explain why the answer makes sense, the gap is conceptual, and that's what competency-based questions test.",
        "Class 11 is the usual pressure point. The jump from Class 10 Science to Class 11 Physics is large: vectors and calculus arrive early, and mechanics alone carries 40 of the 70 theory marks. Students who get help in the first term of Class 11 usually avoid carrying the gap into Class 12.",
      ],
    },
    faqs: [
      { question: "Do I need to be good at maths for physics tuition to work?", answer: "Not before you start. Sessions cover the maths tools physics needs, such as vectors, graphs, trigonometry and basic calculus, as they come up, so a maths gap doesn't hold the physics back." },
      { question: "Can physics tuition help with practicals and the investigatory project?", answer: "Sessions can cover the theory behind each experiment, reading and recording observations, error analysis and viva preparation. The experiments themselves are done in your school lab." },
      { question: "Is online physics tuition suitable for JEE and NEET?", answer: "Yes, once board-level concepts are solid. The same 1-to-1 format then moves to multi-concept problems and timed practice." },
    ],
    keywords: {
      secondary: ["online physics tutor", "class 11 physics tuition", "class 12 physics tuition", "physics numericals help", "physics tuition for boards"],
      related: [
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online chemistry tuition", href: "/online-tuition/chemistry" },
        { label: "Class 11 online tuition", href: "/online-tuition/class-11" },
        { label: "Class 12 online tuition", href: "/online-tuition/class-12" },
        { label: "Impulse explained (free)", href: "/learn/physics/impulse" },
        { label: "Online science tuition for Classes 9–10", href: "/online-tuition/science" },
      ],
    },
  },

  chemistry: {
    answer: {
      question: "Why do students struggle with chemistry, and how does tuition help?",
      answer:
        "Students struggle with chemistry when it turns into a list to memorise: reactions, formulas, exceptions. Underneath, most of it follows a small number of ideas, such as the mole, electron arrangement, bonding and why electrons move in a reaction. Chemistry tuition helps by teaching those ideas first, so the reactions make sense instead of needing to be memorised one by one.",
    },
    charts: [["chemistry", 11], ["chemistry", 12]],
    syllabus: {
      heading: "The chemistry syllabus for Classes 11 and 12",
      intro:
        "Each CBSE chemistry paper is 70 marks of theory plus 30 marks of practicals, and CBSE gives a mark to every unit. Physical, inorganic and organic chemistry are all examined, with organic chemistry carrying a large share in both years. In Classes 9 and 10, chemistry sits inside Science: matter, atoms and molecules, reactions, acids and bases, metals and carbon compounds.",
    },
    ladder: {
      title: "The chain chemistry is built on",
      caption: "Organic chemistry feels impossible when bonding or electron movement is shaky. The fix starts lower down.",
      rungs: [
        "Atoms, molecules and the mole concept",
        "Structure of atom and electron configuration",
        "Periodic trends and chemical bonding",
        "Equilibrium, thermodynamics and redox",
        "Organic basics: hybridisation, inductive and resonance effects",
        "Reaction mechanisms and named reactions",
      ],
    },
    gaps: {
      heading: "Chemistry learning gaps a tutor looks for",
      intro: "These are the most common places chemistry understanding breaks down.",
      items: [
        { title: "The mole as a memorised formula", detail: "Students who can't picture what a mole is find stoichiometry, concentration and solutions problems confusing in both Class 11 and Class 12." },
        { title: "Balancing equations by trial and error", detail: "Without conservation of atoms and charge as the reason, redox balancing becomes guesswork." },
        { title: "Bonding learnt as rules, not reasons", detail: "Hybridisation and molecular shape memorised chapter by chapter, instead of understood once and reused." },
        { title: "Organic reactions memorised as a list", detail: "Treating each named reaction as a separate fact, instead of seeing the handful of mechanisms that repeat." },
        { title: "Physical chemistry numericals", detail: "Thermodynamics, equilibrium, electrochemistry and kinetics questions fail on units, logarithms or rearranging equations." },
        { title: "Exceptions without the trend", detail: "Learning anomalies in the periodic table without first being secure on the trend they are exceptions to." },
      ],
    },
    approach: {
      heading: "How chemistry is taught 1-to-1",
      intro: "Chemistry sessions teach the underlying ideas first, then use them on reactions and numericals.",
      steps: [
        { title: "Assess the foundation", description: "Check the mole concept, atomic structure and bonding before the current chapter." },
        { title: "Mechanism over memory", description: "Organic reactions are grouped by mechanism, so one idea explains many reactions." },
        { title: "Numericals step by step", description: "Physical chemistry problems are solved with units carried through every line." },
        { title: "Exam-style writing", description: "Practice writing reasons and equations the way CBSE marking schemes reward." },
      ],
    },
    examFacts: {
      heading: "Chemistry exam facts",
      facts: [
        { label: "Theory paper", value: "70 marks, 3 hours, Classes 11 and 12" },
        { label: "Practicals", value: "30 marks" },
        { label: "Heaviest Class 11 units", value: "Organic Chemistry: Basic Principles and Techniques (11), Hydrocarbons (10)" },
        { label: "Heaviest Class 12 unit", value: "Electrochemistry (9), with the five organic units together worth 33 marks" },
      ],
      sourceUrl: "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Chemistry_SecP2_2026-27.pdf",
      sourceLabel: "CBSE Chemistry curriculum 2026-27",
    },
    guide: {
      heading: "How to tell if chemistry tuition is the right next step",
      paragraphs: [
        "If your child spends most of their chemistry time memorising and still forgets reactions before the test, the problem isn't effort. They are missing the ideas that make the content predictable. That's the clearest sign 1-to-1 help will pay off, because a tutor can rebuild those ideas faster than re-reading notes ever will.",
        "Chemistry also connects to almost every science path. NEET aspirants need it alongside biology, JEE aspirants alongside physics and maths. Closing gaps in Class 11 matters especially, because Class 12 organic chemistry assumes the Class 11 basics are already secure.",
      ],
    },
    faqs: [
      { question: "Can tuition make organic chemistry easier?", answer: "Usually, yes. Most difficulty comes from memorising reactions as isolated facts. Once a student understands electron movement, inductive and resonance effects, and a handful of mechanisms, most named reactions follow a pattern they can reason through." },
      { question: "Does chemistry tuition include physical chemistry numericals?", answer: "Yes. Thermodynamics, equilibrium, electrochemistry, solutions and kinetics numericals are a regular part of sessions, with attention to units and the maths behind them." },
      { question: "Is Class 9 and 10 chemistry covered?", answer: "Yes, as part of online science tuition. That covers chemical reactions, acids, bases and salts, metals and non-metals, and carbon compounds." },
    ],
    keywords: {
      secondary: ["online chemistry tutor", "organic chemistry tuition", "class 12 chemistry tuition", "chemistry numericals help", "chemistry tuition classes online"],
      related: [
        { label: "Online physics tuition", href: "/online-tuition/physics" },
        { label: "Online biology tuition", href: "/online-tuition/biology" },
        { label: "Class 12 online tuition", href: "/online-tuition/class-12" },
        { label: "Acetone formula explained", href: "/learn/chemistry/acetone" },
        { label: "Indicators of acids and bases", href: "/learn/chemistry/indicators-acids-bases" },
        { label: "Online science tuition for Classes 9–10", href: "/online-tuition/science" },
      ],
    },
  },

  biology: {
    answer: {
      question: "How is biology tuition different from just revising notes?",
      answer:
        "Biology looks like a memory subject, but board questions increasingly test understanding of processes: why a pathway works the way it does, what happens if one step fails, and how to read a diagram or data table. Biology tuition turns notes into connected processes, practises labelled diagrams and trains the precise terminology the marking scheme expects.",
    },
    charts: [["biology", 11], ["biology", 12]],
    syllabus: {
      heading: "The biology syllabus for Classes 11 and 12",
      intro:
        "CBSE biology is a 70-mark theory paper with 30 marks of practicals. Class 11 builds the vocabulary of life science: classification, plant and animal structure, the cell and physiology. Class 12 moves to reproduction, genetics, biotechnology and ecology. In Classes 9 and 10, biology is taught inside Science, as cells, tissues, life processes, reproduction and heredity.",
    },
    ladder: {
      title: "How biology topics build on each other",
      caption: "Genetics and biotechnology in Class 12 depend directly on Class 11 cell biology.",
      rungs: [
        "Cell structure and biomolecules",
        "Cell cycle and cell division",
        "Physiology: how systems work",
        "Reproduction",
        "Inheritance and molecular basis of inheritance",
        "Biotechnology and its applications",
      ],
    },
    gaps: {
      heading: "Biology learning gaps we commonly find",
      intro: "Biology gaps are usually about connections and precision, not effort.",
      items: [
        { title: "Mitosis and meiosis mixed up", detail: "Confusing the stages, the purpose and the outcome of each division undermines reproduction and genetics later on." },
        { title: "Genetics crosses done mechanically", detail: "Punnett squares drawn without understanding dominance, linkage or what the ratios mean, so non-standard questions fail." },
        { title: "Processes memorised as paragraphs", detail: "Photosynthesis, respiration and the cardiac cycle learnt as text rather than as steps with inputs and outputs." },
        { title: "Diagrams without labels that score", detail: "Diagrams that look right but miss the specific labels and orientation marking schemes ask for." },
        { title: "Imprecise terminology", detail: "Using everyday words where a defined term is needed, such as 'food' for glucose or 'breathing' for respiration, costs marks." },
        { title: "Data and case-based questions", detail: "Reading a graph, experiment or case passage and applying a concept to it, the question types competency-based papers lean on." },
      ],
    },
    approach: {
      heading: "How a biology tutor structures sessions",
      intro: "Each topic is turned from a page of notes into something the student can explain and draw.",
      steps: [
        { title: "Map the process", description: "Each process is broken into steps, inputs and outputs, and why each step happens." },
        { title: "Draw and label", description: "The diagrams that recur in board papers are practised until the student can draw them from memory." },
        { title: "Explain it back", description: "The student explains the topic aloud. Gaps show up quickly, and precise terms replace vague ones." },
        { title: "Apply to new cases", description: "Case-based and assertion-reason questions check understanding, not recall." },
      ],
    },
    examFacts: {
      heading: "Biology exam facts",
      facts: [
        { label: "Theory paper", value: "70 marks, 3 hours, Classes 11 and 12" },
        { label: "Practicals", value: "30 marks" },
        { label: "Heaviest Class 12 unit", value: "Genetics and Evolution, 20 marks" },
        { label: "Heaviest Class 11 unit", value: "Human Physiology, 18 marks" },
      ],
      sourceUrl: "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Biology_SecP2_2026-27.pdf",
      sourceLabel: "CBSE Biology curriculum 2026-27",
    },
    guide: {
      heading: "Getting the most from biology tuition",
      paragraphs: [
        "Biology rewards steady work more than last-minute effort, because the volume is large and the topics connect. Weekly 1-to-1 sessions that keep each chapter connected to the last usually work better than intensive revision before exams. If your child is aiming for NEET, the depth needed for biology is higher still, and gaps from Class 11 physiology and cell biology need closing before Class 12.",
        "When you choose a biology tutor, check that they practise diagrams and terminology, not just explanation. Many marks in a biology paper depend on precision: the exact label, the exact term, the sequence written in order. A tutor who reads out notes can't build that.",
      ],
    },
    faqs: [
      { question: "Is biology tuition useful for NEET preparation?", answer: "Yes. NEET biology draws heavily on the NCERT Class 11 and 12 content, so closing gaps in the board syllabus is directly useful. Sessions can move to NEET-style questions once concepts are secure." },
      { question: "Can a tutor help my child with biology diagrams?", answer: "Yes. Diagram practice is built into sessions, covering the structures and processes that recur in board papers, with labels and orientation that match marking schemes." },
      { question: "Does biology tuition cover Class 9 and 10?", answer: "Classes 9 and 10 biology is part of online science tuition: cells, tissues, life processes, control and coordination, reproduction and heredity." },
    ],
    keywords: {
      secondary: ["online biology tutor", "class 12 biology tuition", "biology tuition for NEET", "class 11 biology tuition", "biology diagrams help"],
      related: [
        { label: "Online chemistry tuition", href: "/online-tuition/chemistry" },
        { label: "Class 11 online tuition", href: "/online-tuition/class-11" },
        { label: "Class 12 online tuition", href: "/online-tuition/class-12" },
        { label: "Online science tuition for Classes 9–10", href: "/online-tuition/science" },
        { label: "CBSE online tuition", href: "/online-tuition/cbse" },
      ],
    },
  },

  english: {
    answer: {
      question: "What does English tuition improve?",
      answer:
        "English tuition improves three separate skills that schools often test together: reading comprehension, writing with correct grammar, and answering literature questions. A student can be strong in one and weak in another. A 1-to-1 English tutor works out which skill is holding marks back, whether that's inference in reading, structure in writing or grammar in context, and coaches that skill directly.",
    },
    charts: [["english", 10]],
    syllabus: {
      heading: "What English covers from Class 3 to Class 12",
      intro:
        "The CBSE Class 10 English Language and Literature paper is the clearest picture of how English is assessed: reading, writing with grammar, and literature, with literature worth half the theory marks. Earlier classes build the same three skills, and Classes 11 and 12 extend them with longer writing and deeper literary analysis.",
      areas: [
        {
          heading: "Classes 3–8: foundations",
          items: [
            "Reading fluency and comprehension of short passages",
            "Parts of speech, tenses and sentence structure",
            "Paragraph and short composition writing",
            "Vocabulary in context",
          ],
        },
        {
          heading: "Classes 9–10: board-style English",
          items: [
            "Discursive and case-based unseen passages",
            "Grammar in context: tenses, modals, reported speech",
            "Formal letters and analytical paragraphs on a chart or graph",
            "Literature from First Flight and Footprints without Feet",
          ],
        },
        {
          heading: "Classes 11–12: extended English",
          items: [
            "Note-making and summarising longer passages",
            "Articles, reports, speeches and formal letters",
            "Close reading of prose and poetry",
            "Character, theme and extract-based literature answers",
          ],
        },
      ],
    },
    gaps: {
      heading: "English learning gaps a tutor looks for",
      intro: "English marks are lost in a few predictable places.",
      items: [
        { title: "Reading for facts, missing inference", detail: "Answering what the passage says but not what it implies. Higher-order comprehension questions test exactly that." },
        { title: "Grammar known in isolation", detail: "Getting tense and reported-speech exercises right, but making the same errors in free writing." },
        { title: "Writing without structure", detail: "Letters and paragraphs with the right ideas but no clear opening, sequence or conclusion, which marking rubrics reward." },
        { title: "Literature answers that retell the story", detail: "Summarising the plot instead of answering the question about character, theme or the writer's message." },
        { title: "Word limits and format", detail: "Answers that run far over or under the word count, or miss the required format for a letter or report." },
        { title: "Limited vocabulary range", detail: "Repeating the same simple words, which limits how precisely a student can express an idea." },
      ],
    },
    approach: {
      heading: "How online English tuition works 1-to-1",
      intro: "English tuition gives the student feedback on their own writing, line by line, which a large class rarely can.",
      steps: [
        { title: "Skill diagnosis", description: "A reading passage, a short writing task and a grammar check show which skill needs the most work." },
        { title: "Model, then attempt", description: "The tutor models a strong answer, the student writes their own, and both are compared." },
        { title: "Line-by-line feedback", description: "Written work is corrected live, so grammar and structure improve on the student's own sentences." },
        { title: "Timed practice", description: "Board-style sections under time, keeping to word limits and formats." },
      ],
    },
    examFacts: {
      heading: "English exam facts (CBSE Class 10)",
      facts: [
        { label: "Theory paper", value: "80 marks: Reading 20, Writing and Grammar 20, Literature 40" },
        { label: "Internal assessment", value: "20 marks" },
        { label: "Writing tasks", value: "A formal letter (100–120 words) and an analytical paragraph (100–120 words) on a map, chart or graph" },
        { label: "Literature texts", value: "First Flight and Footprints without Feet (NCERT)" },
      ],
      sourceUrl: "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart1/English_LL_SecP1_2026-27.pdf",
      sourceLabel: "CBSE English Language and Literature curriculum 2026-27",
    },
    guide: {
      heading: "Is English tuition worth it if my child speaks English well?",
      paragraphs: [
        "Often, yes. Speaking fluently and writing well for an exam are different skills. Many fluent speakers lose marks to unstructured answers, grammar slips in free writing, or literature answers that retell rather than analyse. Those are fixable in a few weeks of targeted feedback.",
        "For students still building fluency, 1-to-1 English tuition is even more valuable, because the tutor can work at the student's level and in a supportive setting. Communication and speaking confidence are covered separately in our skills programme, so English tuition can stay focused on reading, writing and literature.",
      ],
    },
    faqs: [
      { question: "Does English tuition include grammar?", answer: "Yes. Grammar is taught in context, inside the student's own reading and writing, because exercises alone rarely fix the errors that appear in free writing." },
      { question: "Can a tutor help with literature answers?", answer: "Yes. Sessions focus on answering what the question asks about character, theme or the writer's message, using evidence from the text within the word limit." },
      { question: "Is spoken English covered?", answer: "English tuition focuses on reading, writing and literature for school. Spoken communication and confidence are covered in our skills mentoring." },
    ],
    keywords: {
      secondary: ["online english tutor", "english grammar tuition", "class 10 english tuition", "english writing skills tuition", "english literature tutor"],
      related: [
        { label: "Communication skills mentoring", href: "/skills" },
        { label: "Class 10 online tuition", href: "/online-tuition/class-10" },
        { label: "Naming words (nouns) explained", href: "/learn/english/naming-words" },
        { label: "Action words (verbs) explained", href: "/learn/english/action-words" },
        { label: "Online social science tuition", href: "/online-tuition/social-science" },
      ],
    },
  },

  science: {
    answer: {
      question: "What does online science tuition cover for Classes 5 to 10?",
      answer:
        "Up to Class 10, science is one subject that combines physics, chemistry and biology, and often some earth science. Online science tuition covers all of it in one plan. A student who is strong in biology but weak in electricity gets time spent on electricity. The aim is to secure the concepts that Class 11 Physics, Chemistry and Biology will assume.",
    },
    charts: [["science", 9], ["science", 10]],
    syllabus: {
      heading: "What CBSE Science covers in Classes 9 and 10",
      intro:
        "For 2026-27, CBSE regrouped Class 9 Science into four themes, including a new Earth as a System chapter, and offers an optional Science at Advanced Level course. Class 10 keeps its five units. Both papers are 80 marks of theory plus 20 marks of internal assessment.",
      areas: [
        {
          heading: "Classes 3–8: building scientific thinking",
          items: [
            "Materials, their properties and changes",
            "Living things: plants, animals, the human body and health",
            "Force, motion, light, heat and electricity basics",
            "Observation, measurement and simple experiments",
          ],
        },
      ],
    },
    ladder: {
      title: "Where Class 9–10 science leads",
      caption: "Each strand of school science feeds a separate Class 11 subject, so a gap here follows the student.",
      rungs: [
        "Observation, measurement and units",
        "Matter, atoms and molecules",
        "Motion, force and energy",
        "Life processes, reproduction and heredity",
        "Reactions, electricity and light",
        "Class 11 Physics, Chemistry and Biology",
      ],
    },
    gaps: {
      heading: "Science learning gaps we see in Classes 9 and 10",
      intro: "Because science combines three disciplines, gaps are often uneven: strong in one strand, weak in another.",
      items: [
        { title: "Chemical equations", detail: "Writing and balancing equations, and knowing reaction types, which Class 10 chemistry depends on." },
        { title: "Electricity numericals", detail: "Ohm's law, series and parallel resistance, and power calculations, which carry real marks in the Effects of Current unit." },
        { title: "Ray diagrams in light", detail: "Drawing accurate ray diagrams for mirrors and lenses, and using sign conventions." },
        { title: "Heredity and reproduction", detail: "Confusing traits, genes and inheritance patterns, and the stages of reproduction in plants and animals." },
        { title: "Atoms and molecules", detail: "Mole and valency ideas that Class 9 introduces and Class 11 chemistry relies on." },
        { title: "Competency-based questions", detail: "Applying a concept to an unfamiliar real-life situation, rather than recalling a textbook answer." },
      ],
    },
    approach: {
      heading: "How science tuition is planned",
      intro: "One mentor, three disciplines, one plan weighted toward the student's weak strand.",
      steps: [
        { title: "Strand-by-strand assessment", description: "Physics, chemistry and biology topics are assessed separately, so uneven gaps show." },
        { title: "Weighted plan", description: "Session time follows the gaps and the unit weightage, not an equal split." },
        { title: "Concept to application", description: "Each concept is taught and then applied to case-based and real-life questions." },
        { title: "Board-ready practice", description: "Class 10 students practise diagrams, numericals and answers in the board format." },
      ],
    },
    examFacts: {
      heading: "Science exam facts",
      facts: [
        { label: "CBSE Class 10 Science", value: "80 marks theory + 20 marks internal assessment across five units" },
        { label: "Heaviest Class 10 units", value: "Chemical Substances and World of Living, 25 marks each" },
        { label: "CBSE Class 9 Science (2026-27)", value: "80 marks theory: World of Living 27, Matter 25, Motion, Force, Work and Sound 23, Earth as a System 5" },
        { label: "Optional in Class 9", value: "Science at Advanced Level, a new CBSE course for 2026-27" },
      ],
      sourceUrl: CURRICULUM_INDEX_URL,
      sourceLabel: "CBSE Curriculum 2026-27",
    },
    guide: {
      heading: "Choosing a science tutor for Classes 9 and 10",
      paragraphs: [
        "Science tutors are often strong in one discipline and thinner in the others. Ask how a tutor handles all three strands, and whether the plan is based on where your child is actually weak. A child who loses marks mainly on electricity numericals needs different sessions from one who loses them on chemical equations.",
        "Classes 9 and 10 also decide the stream a student takes in Class 11. A science tutor who builds genuine understanding, not only board scores, makes that choice easier, because the student can see which strand they enjoy and do well in.",
      ],
    },
    faqs: [
      { question: "Does science tuition cover physics, chemistry and biology?", answer: "Yes. Up to Class 10 they are taught together as science, and one mentor covers all three, weighting time toward the student's weaker strand." },
      { question: "What changed in Class 9 Science for 2026-27?", answer: "CBSE regrouped Class 9 Science into four units: World of Living, Matter, Motion, Force, Work and Sound, and a new Earth as a System chapter. It also offers an optional Science at Advanced Level course. Sessions follow the student's current syllabus." },
      { question: "What happens after Class 10?", answer: "Science splits into Physics, Chemistry and Biology. Students continue with a subject-specific mentor on our physics, chemistry or biology tuition pages." },
    ],
    keywords: {
      secondary: ["online science tutor", "class 10 science tuition", "class 9 science tuition", "science tuition classes online", "cbse science tutor"],
      related: [
        { label: "Online physics tuition (Classes 11–12)", href: "/online-tuition/physics" },
        { label: "Online chemistry tuition", href: "/online-tuition/chemistry" },
        { label: "Online biology tuition", href: "/online-tuition/biology" },
        { label: "Class 9 online tuition", href: "/online-tuition/class-9" },
        { label: "Class 10 online tuition", href: "/online-tuition/class-10" },
        { label: "Indicators of acids and bases", href: "/learn/chemistry/indicators-acids-bases" },
      ],
    },
  },

  "computer-science": {
    answer: {
      question: "What does computer science tuition focus on?",
      answer:
        "Computer science tuition focuses on programming and computational thinking: breaking a problem into steps and writing code that solves it. In CBSE Classes 11 and 12 that means Python, plus SQL and databases in Class 12. A 1-to-1 tutor watches the student write and debug code live, which is where most learning in programming happens.",
    },
    charts: [["computer-science", 11], ["computer-science", 12]],
    syllabus: {
      heading: "The CBSE Computer Science syllabus (Classes 11 and 12)",
      intro:
        "CBSE Computer Science (code 083) is a 70-mark theory paper with 30 marks of practicals. Programming in Python carries most of the theory marks in both years. Class 12 adds computer networks and database management with SQL, including connecting Python to a database.",
    },
    ladder: {
      title: "The programming skill ladder",
      caption: "Students who struggle with file handling or stacks in Class 12 usually have a gap in loops or functions.",
      rungs: [
        "Problem solving and algorithms",
        "Variables, data types and operators",
        "Conditions and loops",
        "Strings, lists, tuples and dictionaries",
        "Functions and exception handling",
        "Files, stacks, SQL and Python–SQL connectivity",
      ],
    },
    gaps: {
      heading: "Programming gaps we commonly find",
      intro: "Programming gaps show up as code that 'almost works'.",
      items: [
        { title: "Writing code before the logic", detail: "Typing before working out the steps, so the program grows by trial and error." },
        { title: "Loops and off-by-one errors", detail: "Unsure where a loop starts and stops, or how range() works, which breaks pattern, list and string programs." },
        { title: "Mutable vs immutable data", detail: "Confusion between lists and tuples, and what happens when a list is changed inside a function." },
        { title: "Reading error messages", detail: "Not knowing how to read a traceback, so debugging becomes guessing." },
        { title: "File handling modes", detail: "Mixing up text and binary files, read, write and append modes, and the pickle and csv modules." },
        { title: "SQL joins and grouping", detail: "Writing single-table queries comfortably but struggling with GROUP BY, aggregate functions and joins." },
      ],
    },
    approach: {
      heading: "How a computer science tutor teaches",
      intro: "Sessions are hands-on: the student writes the code, and the tutor coaches.",
      steps: [
        { title: "Trace before typing", description: "The student dry-runs code on paper first, the skill board output-prediction questions test." },
        { title: "Live coding", description: "The student writes code while the tutor watches and asks questions, rather than copying solutions." },
        { title: "Debug together", description: "Errors are read and fixed by the student, with the tutor guiding." },
        { title: "Practical and project prep", description: "Lab programs, SQL queries and the project are practised for the practical exam." },
      ],
    },
    examFacts: {
      heading: "Computer Science exam facts",
      facts: [
        { label: "Theory paper", value: "70 marks, Classes 11 and 12" },
        { label: "Practicals", value: "30 marks, including a Python program, SQL queries, report file, project and viva" },
        { label: "Class 11 split", value: "Computer Systems 10, Programming 45, Society, Law and Ethics 15" },
        { label: "Class 12 split", value: "Programming 40, Computer Networks 10, Database Management 20" },
      ],
      sourceUrl: "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Computer_Science_SecP2_2026-27.pdf",
      sourceLabel: "CBSE Computer Science curriculum 2026-27",
    },
    guide: {
      heading: "Making programming click",
      paragraphs: [
        "Programming is learnt by doing, and the hardest moment is when code doesn't work and the student doesn't know why. In a class of forty, that moment is often spent waiting. In 1-to-1 tuition, the tutor sees the error as it happens and teaches the student to fix it, which is the skill that transfers to every new problem.",
        "For students in Classes 5 to 10, computer science tuition can cover school computer applications and an introduction to programming. For Classes 11 and 12, it follows the CBSE 083 syllabus directly, including practical-exam and project preparation.",
      ],
    },
    faqs: [
      { question: "Which programming language does computer science tuition use?", answer: "For CBSE Classes 11 and 12, Python, as the syllabus requires, plus SQL in Class 12. Younger students can start with programming fundamentals suited to their school syllabus." },
      { question: "Do I need to install anything for online sessions?", answer: "Python and a code editor on the student's computer is enough. The tutor can help set them up in the first session." },
      { question: "Can tuition help with the Class 12 project?", answer: "Sessions can guide planning, structure, coding practices and debugging for the project, but the student writes the project themselves, as the practical exam requires." },
    ],
    keywords: {
      secondary: ["online computer science tutor", "python tuition for class 12", "class 11 computer science tuition", "cbse computer science 083 tuition", "sql tuition class 12"],
      related: [
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Class 11 online tuition", href: "/online-tuition/class-11" },
        { label: "Class 12 online tuition", href: "/online-tuition/class-12" },
        { label: "CBSE online tuition", href: "/online-tuition/cbse" },
        { label: "Billion to million conversion", href: "/learn/conversions/billion-to-million" },
      ],
    },
  },

  "social-science": {
    answer: {
      question: "How does social science tuition help with marks?",
      answer:
        "Social science marks depend on two things: understanding how events, places and systems connect, and writing answers that make the right points in the right order within a word limit. Social science tuition builds both. It links history, geography, political science and economics into a story the student understands, then practises structured answers and map work.",
    },
    charts: [["social-science", 10]],
    syllabus: {
      heading: "What Social Science covers in CBSE Class 10",
      intro:
        "The CBSE Class 10 Social Science paper gives equal weight, 20 marks each, to History, Geography, Political Science and Economics. History and Geography include map-pointing marks. Earlier classes build the same four disciplines with the new NCERT Exploring Society: India and Beyond books in Classes 6 to 8.",
    },
    gaps: {
      heading: "Social science learning gaps we see",
      intro: "Most lost marks in social science come from how answers are written, not from what the student knows.",
      items: [
        { title: "Dates without the story", detail: "Memorising events and years without understanding cause and effect, so 'why' and 'explain' questions get weak answers." },
        { title: "Map work", detail: "Locating and labelling places on outline maps, which carries specific marks in both History and Geography." },
        { title: "Economics concepts as definitions", detail: "Learning definitions of GDP, sectors or credit without being able to apply them to an example." },
        { title: "Unstructured long answers", detail: "Writing everything the student knows instead of the distinct points the marking scheme looks for." },
        { title: "Political science as opinion", detail: "Answering with personal views instead of the concepts the chapter teaches, such as power-sharing or federalism." },
        { title: "Source and case-based questions", detail: "Reading a passage or source and answering from it, a growing share of competency-based papers." },
      ],
    },
    approach: {
      heading: "How social science is taught 1-to-1",
      intro: "Understanding first, then answer writing, then maps.",
      steps: [
        { title: "Connect the chapter", description: "Each chapter becomes a short cause-and-effect story or concept map before any notes are learnt." },
        { title: "Point-wise answer practice", description: "Answers are written in distinct points, matched to mark value and word limit." },
        { title: "Map drills", description: "The prescribed map items are practised regularly until locating them is quick." },
        { title: "Source-based practice", description: "Case and source passages are used to apply concepts to new material." },
      ],
    },
    examFacts: {
      heading: "Social Science exam facts (CBSE Class 10)",
      facts: [
        { label: "Theory paper", value: "80 marks: History 20, Geography 20, Political Science 20, Economics 20" },
        { label: "Map-pointing marks", value: "History 18 + 2 map, Geography 17 + 3 map" },
        { label: "Internal assessment", value: "20 marks" },
      ],
      sourceUrl: "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart1/SocialScience_SecP1X_2026-27.pdf",
      sourceLabel: "CBSE Social Science curriculum 2026-27 (Class 10)",
    },
    guide: {
      heading: "Why social science deserves the same attention as maths and science",
      paragraphs: [
        "Social science often gets the least study time in Classes 9 and 10, yet it is one of the five main board papers and carries the same 80 theory marks as maths or science. Because the marks depend so much on answer technique, structured practice tends to pay off quickly, often faster than in subjects with deeper foundation gaps.",
        "A good social science tutor won't simply dictate notes. Look for one who checks understanding with 'why' questions, corrects written answers against the marking scheme, and includes map practice every week.",
      ],
    },
    faqs: [
      { question: "Does social science tuition cover all four parts?", answer: "Yes. History, Geography, Political Science and Economics are covered in one plan, with time weighted toward the parts where the student is losing marks." },
      { question: "How is map work practised online?", answer: "Using the prescribed outline maps on screen and on paper. The student locates and labels items while the tutor checks accuracy, the same way it's assessed." },
      { question: "Is social science tuition available for Classes 6 to 8?", answer: "Yes. Sessions follow the student's own textbooks, including NCERT's Exploring Society: India and Beyond series used in CBSE schools for Classes 6 to 8." },
    ],
    keywords: {
      secondary: ["online social science tutor", "class 10 sst tuition", "history geography tuition", "civics economics tuition", "sst tuition online"],
      related: [
        { label: "Class 10 online tuition", href: "/online-tuition/class-10" },
        { label: "Online English tuition", href: "/online-tuition/english" },
        { label: "Class 9 online tuition", href: "/online-tuition/class-9" },
        { label: "CBSE online tuition", href: "/online-tuition/cbse" },
        { label: "State board online tuition", href: "/online-tuition/state-board" },
      ],
    },
  },
};
