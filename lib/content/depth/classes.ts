import type { DepthContent } from "@/lib/content/depth/types";
import { CURRICULUM_INDEX_URL } from "@/lib/content/curriculum";

// Deep content for /online-tuition/class-{3..12}. Classes 9–12 pull their
// marks charts from lib/content/curriculum.ts; Classes 3–8 have no board exam,
// so their syllabus blocks describe the subjects and the NEP stage instead.

const NEP_STAGES = {
  title: "Where this class sits in the NEP 2020 school structure",
  caption: "NEP 2020 replaces the old 10+2 structure with four stages: Foundational, Preparatory, Middle and Secondary.",
};

export const classDepth: Record<string, DepthContent> = {
  "class-3": {
    answer: {
      question: "What should a Class 3 student be able to do?",
      answer:
        "By the end of Class 3 a child should read simple stories on their own and say what happened, add and subtract numbers up to 999 with carrying and borrowing, understand multiplication as repeated addition, and write a few connected sentences. Class 3 is the first year of the Preparatory stage under NEP 2020, so it is when reading and number sense should become secure before the work gets heavier.",
    },
    syllabus: {
      heading: "What Class 3 covers",
      intro:
        "Class 3 moves children from learning to read towards reading to learn. CBSE schools use the new NCERT textbooks written to the National Curriculum Framework 2023, including Maths Mela for maths and Santoor for English. ICSE, State-board and other schools follow their own books, and sessions follow whichever your child uses.",
      areas: [
        { heading: "Mathematics", items: ["Numbers up to 999 and place value (hundreds, tens, ones)", "Addition and subtraction with carrying and borrowing", "Multiplication as repeated addition and early times tables", "Sharing and grouping as a first idea of division", "Measuring length, weight and capacity", "Telling time, reading a calendar and handling money", "Shapes, patterns and simple tally charts"] },
        { heading: "English", items: ["Reading short stories and poems with expression", "Answering questions about what was read", "Nouns, verbs, adjectives and simple sentence order", "Capital letters, full stops and question marks", "Writing three to five connected sentences"] },
        { heading: "Environmental studies (EVS)", items: ["Family, friends and the people around us", "Plants and animals in our surroundings", "Food, water and shelter", "Travel, work and our neighbourhood"] },
      ],
    },
    ladder: { ...NEP_STAGES, rungs: ["Foundational: pre-school to Class 2", "Preparatory: Classes 3–5 (Class 3 starts it)", "Middle: Classes 6–8", "Secondary: Classes 9–12"] },
    gaps: {
      heading: "Class 3 gaps worth catching early",
      intro: "At this age a gap is usually one missing step, and it is quick to fix once someone spots it.",
      items: [
        { title: "Decoding without meaning", detail: "Reading every word correctly but not being able to retell the story. This is the gap most worth catching before Class 4." },
        { title: "Place value", detail: "Not seeing that the 3 in 352 means three hundreds, which makes carrying and borrowing feel like a trick instead of a method." },
        { title: "Counting on fingers", detail: "Still counting on fingers for basic addition facts, which slows every longer sum." },
        { title: "Multiplication as a list to memorise", detail: "Reciting tables without understanding them as groups, so a word problem about equal groups feels unrelated." },
        { title: "Writing a sentence", detail: "Spoken English is fine, but written sentences miss capital letters, full stops or a clear order." },
        { title: "Time and money", detail: "Reading a clock face and working with coins and notes need practice at home as well as in class." },
      ],
    },
    approach: {
      heading: "How Class 3 tuition works",
      intro: "Short, playful sessions with lots of talking, drawing and objects, because an eight-year-old learns by doing.",
      steps: [
        { title: "Friendly check-in", description: "A relaxed look at reading, number skills and writing that feels like a game, not a test." },
        { title: "One gap at a time", description: "Fix the single step that is blocking progress, then move on." },
        { title: "Hands-on first", description: "Use counters, drawings, coins and clocks before written methods." },
        { title: "Parent in the loop", description: "A short note after each session on what to practise for ten minutes a day." },
      ],
    },
    examFacts: {
      heading: "Class 3 at a glance",
      facts: [
        { label: "NEP 2020 stage", value: "Preparatory stage (Classes 3–5). Class 3 is its first year" },
        { label: "Board exam", value: "None. Class 3 is assessed by the school" },
        { label: "CBSE / NCERT textbooks", value: "New NCF 2023 textbooks, including Maths Mela (Maths) and Santoor (English)" },
        { label: "What comes next", value: "Class 4 builds on the same skills with bigger numbers and longer texts" },
      ],
      sourceUrl: "https://ncert.nic.in/textbook.php",
      sourceLabel: "NCERT textbooks",
    },
    guide: {
      heading: "Does a Class 3 child need tuition?",
      paragraphs: [
        "Most Class 3 children don't need tuition in every subject. But if your child avoids reading aloud, guesses answers in maths, or takes much longer than classmates over homework, there is often one specific gap underneath. At this age it is usually small, such as place value, reading for meaning or a few addition facts, and one-to-one help closes it quickly.",
        "The benefit of starting early is that nothing has piled up yet. A gap fixed in Class 3 never becomes the reason a child decides they are 'bad at maths' in Class 6. A short assessment tells you whether help is needed at all, and our free Learn library has simple practice pages such as naming words and action words.",
      ],
    },
    faqs: [
      { question: "Is online tuition suitable for a Class 3 child?", answer: "Yes, if the sessions are short and interactive and a parent helps with the setup. One-to-one sessions keep a young child far more engaged than a group video class, because the mentor responds to them all the time." },
      { question: "How long are Class 3 sessions?", answer: "Shorter than for older students, so attention stays high. Length and frequency are agreed with you after the assessment." },
      { question: "Which boards are covered for Class 3?", answer: "CBSE, ICSE, IGCSE, IB and State boards. Sessions follow your child's own school books." },
    ],
    keywords: {
      secondary: ["class 3 tuition", "class 3 online classes", "tuition for class 3 maths", "class 3 english tuition", "online tutor for class 3"],
      related: [
        { label: "Class 4 online tuition", href: "/online-tuition/class-4" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online English tuition", href: "/online-tuition/english" },
        { label: "Naming words for kids", href: "/learn/english/naming-words" },
        { label: "Action words for kids", href: "/learn/english/action-words" },
      ],
    },
  },

  "class-4": {
    answer: {
      question: "What should a Class 4 student be secure in?",
      answer:
        "By the end of Class 4 a student should read longer passages and answer questions about them, work with numbers up to 10,000, multiply and divide with confidence, recognise simple fractions such as halves and quarters, and write a short paragraph with a beginning and an end. Class 4 is the middle year of the Preparatory stage under NEP 2020, which makes it the best time to firm up foundations before Class 5.",
    },
    syllabus: {
      heading: "What Class 4 covers",
      intro:
        "Class 4 stretches the skills from Class 3 into bigger numbers, longer texts and more independent work. CBSE schools use the new NCERT textbooks written to the National Curriculum Framework 2023, including Maths Mela for maths and Santoor for English. Other boards use their own books, and sessions follow your child's.",
      areas: [
        { heading: "Mathematics", items: ["Numbers up to 10,000 and place value", "Multiplying and dividing larger numbers", "Times tables recalled quickly, not counted out", "Halves, quarters and other simple fractions", "Measurement, including converting metres and centimetres", "Time, the calendar and money in word problems", "Shapes, symmetry, patterns and simple data"] },
        { heading: "English", items: ["Reading longer stories, poems and short non-fiction", "Finding the main idea and details in a passage", "Tenses, pronouns and joining words", "Punctuation, including commas and speech marks", "Writing paragraphs, short letters and descriptions"] },
        { heading: "Environmental studies (EVS)", items: ["Plants, animals and how they depend on each other", "Food, water and keeping healthy", "Homes, families and communities", "Maps of our surroundings and simple directions"] },
      ],
    },
    ladder: { ...NEP_STAGES, rungs: ["Foundational: pre-school to Class 2", "Preparatory: Classes 3–5 (Class 4 is here)", "Middle: Classes 6–8", "Secondary: Classes 9–12"] },
    gaps: {
      heading: "Class 4 gaps we look for",
      intro: "Class 4 is where small Class 3 gaps start to cost time and confidence.",
      items: [
        { title: "Slow times tables", detail: "Counting up in steps instead of recalling facts, which makes long multiplication and division tiring and error-prone." },
        { title: "Division steps", detail: "Losing track of where to write each digit in a division, usually because place value is shaky." },
        { title: "Fractions as pictures only", detail: "Shading half a shape but not knowing that two quarters make a half." },
        { title: "Reading longer passages", detail: "Following a short story but losing the thread in a longer passage or a page of information." },
        { title: "Organising a paragraph", detail: "Writing good sentences that don't add up to a paragraph with a clear order." },
        { title: "Working independently", detail: "Needing an adult to start every homework task, which becomes a bigger problem in Class 5." },
      ],
    },
    approach: {
      heading: "How Class 4 tuition is planned",
      intro: "Two jobs at once: close any Class 3 gaps and keep up with the Class 4 chapters.",
      steps: [
        { title: "Assess both years", description: "Check Class 3 foundations alongside the Class 4 chapters your child is on now." },
        { title: "Fix the blocking gap", description: "Short, focused work on the earlier step, then straight back to current topics." },
        { title: "Build fluency", description: "Regular quick practice of tables and reading so they become automatic." },
        { title: "Grow independence", description: "Teach the child to start and check their own work, with a clear note for parents." },
      ],
    },
    examFacts: {
      heading: "Class 4 at a glance",
      facts: [
        { label: "NEP 2020 stage", value: "Preparatory stage (Classes 3–5). Class 4 is its middle year" },
        { label: "Board exam", value: "None. Class 4 is assessed by the school" },
        { label: "CBSE / NCERT textbooks", value: "New NCF 2023 textbooks, including Maths Mela (Maths) and Santoor (English)" },
        { label: "Next stage", value: "Class 5 ends the Preparatory stage, then the Middle stage begins in Class 6" },
      ],
      sourceUrl: "https://ncert.nic.in/textbook.php",
      sourceLabel: "NCERT textbooks",
    },
    guide: {
      heading: "When to get help in Class 4",
      paragraphs: [
        "Class 4 is often the first year parents notice homework taking much longer than it should. That is usually not a lack of ability. It is one or two foundation skills, such as times tables, place value or reading longer passages, that haven't become automatic yet, so every task takes extra effort.",
        "One-to-one tuition at this stage is about fluency and confidence more than marks. If the assessment shows no real gap, you have peace of mind. If it finds one, it can usually be closed well before Class 5, when the last year of the Preparatory stage leads into separate subjects in Class 6.",
      ],
    },
    faqs: [
      { question: "My Class 4 child is weak in maths. Where do we start?", answer: "Start by finding the exact topic, not by redoing the whole book. In Class 4 the usual culprits are times tables, place value or division steps, and a short assessment shows which one it is." },
      { question: "How often should a Class 4 child have tuition?", answer: "It depends on the gap. Frequency is agreed with you after the assessment and reduced once the gap is closed." },
      { question: "Which boards are covered for Class 4?", answer: "CBSE, ICSE, IGCSE, IB and State boards. Sessions follow your child's own textbooks." },
    ],
    keywords: {
      secondary: ["class 4 tuition", "class 4 online classes", "class 4 maths tuition", "class 4 english tuition", "online tutor for class 4"],
      related: [
        { label: "Class 3 online tuition", href: "/online-tuition/class-3" },
        { label: "Class 5 online tuition", href: "/online-tuition/class-5" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online English tuition", href: "/online-tuition/english" },
        { label: "Naming words for kids", href: "/learn/english/naming-words" },
      ],
    },
  },

  "class-5": {
    answer: {
      question: "What should a Class 5 student be secure in?",
      answer:
        "By the end of Class 5 a student should read fluently with understanding, be confident with the four operations, place value, basic fractions and measurement, and write a short connected paragraph. Class 5 is the last year of the Preparatory stage under NEP 2020, so gaps here carry straight into Class 6, where subjects start to separate.",
    },
    syllabus: {
      heading: "What Class 5 covers",
      intro:
        "Class 5 builds the core skills every later subject uses. CBSE schools use new NCERT textbooks written to the National Curriculum Framework 2023, including Santoor for English. State-board and other schools follow their own books, and sessions follow whichever your child uses.",
      areas: [
        { heading: "Mathematics", items: ["Large numbers and place value", "Multiplication and division, including word problems", "Fractions and decimals", "Measurement of length, weight, capacity, time and money", "Shapes, patterns and simple data"] },
        { heading: "English", items: ["Reading comprehension of stories and poems", "Grammar basics: nouns, verbs, adjectives, tenses", "Writing short paragraphs and letters", "Building vocabulary"] },
        { heading: "Environmental studies / science", items: ["Plants, animals and the human body", "Food, water and shelter", "Our surroundings and the environment", "Simple observation and recording"] },
      ],
    },
    ladder: { ...NEP_STAGES, rungs: ["Foundational: pre-school to Class 2", "Preparatory: Classes 3–5 (Class 5 is here)", "Middle: Classes 6–8", "Secondary: Classes 9–12"] },
    gaps: {
      heading: "Class 5 gaps worth catching early",
      intro: "These gaps are small now and expensive later.",
      items: [
        { title: "Reading without understanding", detail: "Reading aloud fluently but unable to say what a passage meant. Every subject from Class 6 depends on reading to learn." },
        { title: "Times tables and mental maths", detail: "Slow recall of multiplication facts makes division, fractions and every later topic slower and more error-prone." },
        { title: "Place value", detail: "Uncertainty about what each digit is worth, which shows up in large numbers, decimals and column methods." },
        { title: "Fractions as 'parts of a pizza' only", detail: "Recognising a picture of a half but not comparing, adding or placing fractions on a number line." },
        { title: "Writing a connected paragraph", detail: "Sentences that are each correct but don't link into a paragraph with an order and an ending." },
        { title: "Word problems", detail: "Able to calculate, but unsure which operation a word problem needs." },
      ],
    },
    approach: {
      heading: "How Class 5 tuition works",
      intro: "Short, focused, encouraging sessions, because confidence matters as much as content at this age.",
      steps: [
        { title: "Gentle assessment", description: "A friendly check of reading, number skills and writing, not a test that adds pressure." },
        { title: "Small wins first", description: "Start with gaps the child can close quickly to build confidence." },
        { title: "Concrete to abstract", description: "Use objects, drawings and examples before symbols and rules." },
        { title: "Parent updates", description: "Clear notes on what was covered and what to practise at home." },
      ],
    },
    examFacts: {
      heading: "Class 5 at a glance",
      facts: [
        { label: "NEP 2020 stage", value: "Preparatory stage (Classes 3\u20135). Class 5 is its final year" },
        { label: "Board exam", value: "None. Class 5 is assessed by the school" },
        { label: "CBSE / NCERT textbooks", value: "New NCF 2023 textbooks, including Santoor for English" },
        { label: "Next stage", value: "Middle stage, Classes 6\u20138, where subjects separate" },
      ],
      sourceUrl: "https://ncert.nic.in/textbook.php",
      sourceLabel: "NCERT textbooks",
    },
    guide: {
      heading: "Does a Class 5 student need tuition?",
      paragraphs: [
        "Not every Class 5 student does. But Class 5 is the cheapest time to fix a foundation gap. A child who reaches Class 6 unsure of fractions or reading comprehension meets new subjects such as science, social science and a more abstract maths, all at once. One-to-one tuition now is less about marks and more about making sure the next three years build on solid ground.",
        "Watch for avoidance: a child who rushes homework in one subject, guesses rather than works things out, or says a subject is 'boring' may be hiding a gap. A short assessment shows whether there is one, and our free Learn library has practice material such as squares and times-table-style reference pages.",
      ],
    },
    faqs: [
      { question: "How long are Class 5 online tuition sessions?", answer: "Sessions are kept shorter and more interactive for younger students, so attention stays high. The exact length and frequency are set with you after the assessment." },
      { question: "Will online tuition work for a 10-year-old?", answer: "Yes, with the right setup: a quiet space, a parent nearby for the first sessions, and a mentor who keeps things interactive. One-to-one sessions hold a young child's attention far better than a group video class." },
      { question: "Which boards are covered for Class 5?", answer: "CBSE, ICSE, IGCSE, IB and State boards. Sessions follow your child's own textbooks." },
    ],
    keywords: {
      secondary: ["class 5 tuition", "class 5 online classes", "tuition for class 5 maths", "class 5 english tuition", "primary school tutor online"],
      related: [
        { label: "Class 4 online tuition", href: "/online-tuition/class-4" },
        { label: "Class 6 online tuition", href: "/online-tuition/class-6" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online English tuition", href: "/online-tuition/english" },
        { label: "Squares 1 to 30", href: "/learn/maths/squares-1-to-30" },
        { label: "Naming words for kids", href: "/learn/english/naming-words" },
      ],
    },
  },

  "class-6": {
    answer: {
      question: "What changes in Class 6?",
      answer:
        "Class 6 is the first year of the Middle stage under NEP 2020. Subjects become distinct: Mathematics, Science, Social Science and languages each get their own textbook and more abstract content. In CBSE schools the NCERT books are Ganita Prakash for maths, Curiosity for science, Exploring Society: India and Beyond for social science and Poorvi for English. The main risk is that a Class 5 gap meets this jump.",
    },
    syllabus: {
      heading: "What Class 6 covers",
      intro: "Class 6 CBSE schools use the NCERT textbooks written to the National Curriculum Framework 2023. Other boards follow their own books, and sessions follow your child's syllabus.",
      areas: [
        { heading: "Mathematics (Ganita Prakash): typical topics", items: ["Patterns in mathematics and number play", "Lines, angles and basic geometry", "Fractions and integers", "Perimeter and area", "Data handling and presentation", "Prime numbers and factors"] },
        { heading: "Science (Curiosity): typical topics", items: ["Diversity in the living world", "Materials and their properties", "Measurement of length and motion", "Temperature, heat and states of water", "Food and nutrition"] },
        { heading: "Social Science (Exploring Society: India and Beyond): typical topics", items: ["Locating places on Earth and maps", "India's cultural and historical roots", "Governance and democracy basics", "Economic activities around us"] },
      ],
    },
    ladder: { ...NEP_STAGES, rungs: ["Foundational: pre-school to Class 2", "Preparatory: Classes 3–5", "Middle: Classes 6–8 (Class 6 starts it)", "Secondary: Classes 9–12"] },
    gaps: {
      heading: "Class 6 gaps we look for",
      intro: "Most Class 6 difficulties are leftovers from the Preparatory years meeting new material.",
      items: [
        { title: "Fractions and integers", detail: "Negative numbers and fraction operations arrive properly in Class 6. A weak Class 5 fraction base makes both hard." },
        { title: "Reading a science text", detail: "Science textbooks ask students to read, observe and explain, not just remember. Weak reading comprehension shows up here first." },
        { title: "Maps and direction", detail: "Social science map skills, such as directions, scale and symbols, are new and need practice." },
        { title: "Prime numbers and factors", detail: "Factors, multiples, primes and divisibility rules underpin fractions and algebra later." },
        { title: "Explaining reasoning", detail: "The new NCERT books ask 'why' and 'how do you know'. Students used to one-word answers find this hard." },
        { title: "Study routine", detail: "More subjects and more homework mean organisation becomes a real skill for the first time." },
      ],
    },
    approach: {
      heading: "How Class 6 tuition is planned",
      intro: "Two jobs at once: close any Class 5 gaps, and keep pace with the new subjects.",
      steps: [
        { title: "Assess old and new", description: "Check Class 5 foundations alongside current Class 6 chapters." },
        { title: "Fix the foundation fast", description: "Short, focused work on the earlier gap, then straight back to Class 6." },
        { title: "Explain, don't recite", description: "Practise answering 'why' questions the new textbooks emphasise." },
        { title: "Build a routine", description: "Help the student organise homework and revision across subjects." },
      ],
    },
    examFacts: {
      heading: "Class 6 at a glance",
      facts: [
        { label: "NEP 2020 stage", value: "Middle stage (Classes 6\u20138). Class 6 is its first year" },
        { label: "Board exam", value: "None. Class 6 is assessed by the school" },
        { label: "CBSE / NCERT textbooks", value: "Ganita Prakash (Maths), Curiosity (Science), Exploring Society: India and Beyond (Social Science), Poorvi (English)" },
        { label: "First board exam", value: "Class 10, four years ahead" },
      ],
      sourceUrl: "https://ncert.nic.in/textbook.php",
      sourceLabel: "NCERT textbooks",
    },
    guide: {
      heading: "Helping a child through the jump to Class 6",
      paragraphs: [
        "Parents often notice Class 6 as the year a confident child suddenly finds school harder. That's normal: there are more subjects, more reading and more abstract ideas. It usually shows a foundation gap, not a lack of ability. The goal of tuition here is to stop that gap from widening through the Middle stage.",
        "If your child prefers one subject strongly over the others, use the assessment to check whether the weaker subject has a specific gap behind it. Often it does, and it's small enough to close in a term.",
      ],
    },
    faqs: [
      { question: "Which textbooks does Class 6 tuition follow?", answer: "Your child's own school textbooks. For CBSE schools that's the NCERT Ganita Prakash, Curiosity, Exploring Society: India and Beyond and Poorvi series. ICSE, IGCSE, IB and State-board books are also supported." },
      { question: "Should my child get tuition for every subject?", answer: "Usually not. The assessment shows which subject actually has gaps, and tuition focuses there. Many Class 6 students need help with just maths or just science." },
      { question: "Is Class 6 too early for tuition?", answer: "Class 6 is a good time to fix a gap, because the content is still manageable and there is no board exam pressure. Fixing it now is far easier than in Class 9." },
    ],
    keywords: {
      secondary: ["class 6 tuition", "class 6 online classes", "class 6 maths tuition", "ganita prakash class 6 help", "class 6 science tuition"],
      related: [
        { label: "Class 5 online tuition", href: "/online-tuition/class-5" },
        { label: "Class 7 online tuition", href: "/online-tuition/class-7" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Prime numbers 1 to 100", href: "/learn/maths/prime-numbers-1-to-100" },
        { label: "Online science tuition", href: "/online-tuition/science" },
      ],
    },
  },

  "class-7": {
    answer: {
      question: "What does Class 7 tuition focus on?",
      answer:
        "Class 7 tuition focuses on the topics that later algebra and science depend on: integers, fractions and decimals, simple equations, ratio and proportion in maths, and in science, heat, acids and bases, motion and the life processes. Class 7 is the middle of the Middle stage, a good year to secure concepts before Class 8 prepares for the secondary years.",
    },
    syllabus: {
      heading: "What Class 7 covers",
      intro: "CBSE schools use the NCERT Ganita Prakash (maths), Curiosity (science), Exploring Society: India and Beyond (social science) and Poorvi (English) books. Other boards use their own texts, and sessions follow your child's.",
      areas: [
        { heading: "Mathematics: typical topics", items: ["Integers and operations on them", "Fractions and decimals", "Expressions, simple equations and early algebra", "Ratio, proportion and percentages", "Lines, angles, triangles and their properties", "Data handling and probability ideas"] },
        { heading: "Science: typical topics", items: ["Acids, bases and neutralisation", "Heat and temperature", "Physical and chemical changes", "Nutrition, respiration and transport in living things", "Motion, time and electric circuits"] },
        { heading: "Social Science: typical topics", items: ["Geography: environment, air, water and land", "History: medieval India", "Civics: democracy, government and equality", "Economic life and markets"] },
      ],
    },
    ladder: { ...NEP_STAGES, rungs: ["Foundational: pre-school to Class 2", "Preparatory: Classes 3–5", "Middle: Classes 6–8 (Class 7 is the midpoint)", "Secondary: Classes 9–12"] },
    gaps: {
      heading: "Class 7 learning gaps we find",
      intro: "Class 7 gaps are mostly early-algebra and early-science reasoning.",
      items: [
        { title: "Integer rules", detail: "Rules for adding, subtracting and multiplying negatives memorised without understanding, and then misapplied." },
        { title: "Simple equations", detail: "Moving terms across the equals sign mechanically, without seeing it as doing the same thing to both sides." },
        { title: "Percentages and ratio", detail: "Percentage-increase and proportion word problems, which reappear in Class 8 and throughout secondary maths." },
        { title: "Physical vs chemical change", detail: "Classifying changes by appearance rather than by whether a new substance forms." },
        { title: "Diagrams in science", detail: "Drawing and labelling the digestive, respiratory and circulatory systems accurately." },
        { title: "Long-answer writing", detail: "Social science answers that list facts without explaining them." },
      ],
    },
    approach: {
      heading: "How Class 7 tuition runs",
      intro: "The aim is understanding that holds, not just marks this term.",
      steps: [
        { title: "Assessment", description: "A short check across maths, science and the student's weaker subject." },
        { title: "Concept repair", description: "Fix the misconception behind the error, such as integer rules or equation balancing." },
        { title: "Apply it", description: "Use the concept on word problems and real-life examples." },
        { title: "Keep pace", description: "Stay aligned with the school's chapter schedule so the student is never behind in class." },
      ],
    },
    examFacts: {
      heading: "Class 7 at a glance",
      facts: [
        { label: "NEP 2020 stage", value: "Middle stage (Classes 6\u20138)" },
        { label: "Board exam", value: "None. Class 7 is assessed by the school" },
        { label: "CBSE / NCERT textbooks", value: "Ganita Prakash (Maths), Curiosity (Science), Exploring Society: India and Beyond (Social Science), Poorvi (English)" },
        { label: "First board exam", value: "Class 10, three years ahead" },
      ],
      sourceUrl: "https://ncert.nic.in/textbook.php",
      sourceLabel: "NCERT textbooks",
    },
    guide: {
      heading: "Why Class 7 matters more than it seems",
      paragraphs: [
        "Class 7 rarely feels urgent because there's no board exam in sight. But early algebra, integers, ratio and proportion in Class 7 are what Class 9 and 10 maths are built on. Students who are shaky here often feel fine until Class 9, when quadratic equations and coordinate geometry suddenly feel impossible.",
        "If your child's maths marks dip in Class 7, look first at negative numbers and simple equations. A few targeted sessions now usually save months later.",
      ],
    },
    faqs: [
      { question: "What maths topics are hardest in Class 7?", answer: "Typically integers, simple equations, and ratio, proportion and percentage word problems. All three are foundations for secondary-school algebra." },
      { question: "Does Class 7 tuition include science practical understanding?", answer: "Yes. Sessions explain the activities and experiments in the science book, what is being tested and why the result happens, so the student can answer activity-based questions." },
      { question: "Can my child do tuition for one subject only?", answer: "Yes. Most Class 7 students focus on one or two subjects where the assessment shows gaps." },
    ],
    keywords: {
      secondary: ["class 7 tuition", "class 7 online classes", "class 7 maths tuition", "class 7 science tuition", "class 7 tutor online"],
      related: [
        { label: "Class 6 online tuition", href: "/online-tuition/class-6" },
        { label: "Class 8 online tuition", href: "/online-tuition/class-8" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Indicators of acids and bases", href: "/learn/chemistry/indicators-acids-bases" },
        { label: "Online social science tuition", href: "/online-tuition/social-science" },
      ],
    },
  },

  "class-8": {
    answer: {
      question: "Why is Class 8 an important year for tuition?",
      answer:
        "Class 8 is the last year of the Middle stage. The next year, Class 9, starts the secondary syllabus that leads to the Class 10 board exam. Topics like linear equations, exponents, algebraic identities, squares and cubes in maths, and force, pressure, cells and chemical effects in science are the base Class 9 builds on. Class 8 is the last year without board pressure to close gaps.",
    },
    syllabus: {
      heading: "What Class 8 covers",
      intro: "CBSE schools use NCERT's Ganita Prakash, Curiosity, Exploring Society: India and Beyond and Poorvi books for Class 8. ICSE, IGCSE, IB and State-board students follow their own books, and sessions follow the student's syllabus.",
      areas: [
        { heading: "Mathematics: typical topics", items: ["Rational numbers", "Squares, square roots, cubes and cube roots", "Exponents and powers", "Linear equations in one variable", "Algebraic expressions and identities", "Mensuration and data handling"] },
        { heading: "Science: typical topics", items: ["Cells and the micro-organism world", "Force, friction and pressure", "Light and sound", "Electricity and its effects", "Materials: elements, compounds and mixtures", "Health and the human body"] },
        { heading: "Social Science: typical topics", items: ["Resources and how they are used", "Modern Indian history", "The Constitution and how government works", "The economy and public services"] },
      ],
    },
    ladder: { ...NEP_STAGES, rungs: ["Foundational: pre-school to Class 2", "Preparatory: Classes 3–5", "Middle: Classes 6–8 (Class 8 ends it)", "Secondary: Classes 9–12"] },
    gaps: {
      heading: "Class 8 gaps that show up later in Class 9",
      intro: "These are the gaps that become painful when the secondary syllabus starts.",
      items: [
        { title: "Algebraic identities", detail: "Expanding (a + b)² and factorising are used constantly in Class 9 polynomials. Slow or uncertain identity use slows everything down." },
        { title: "Exponents and powers", detail: "Laws of exponents and negative powers feed into scientific notation, number systems and physics calculations." },
        { title: "Linear equations", detail: "Solving and forming equations from word problems, the base for linear equations in two variables in Class 9." },
        { title: "Squares and square roots", detail: "Recognising perfect squares and estimating roots, used in Pythagoras, surds and mensuration." },
        { title: "Force and pressure concepts", detail: "Everyday ideas about force that Class 9 laws of motion will directly challenge." },
        { title: "Cells and living things", detail: "What cells are and how organisms are organised, which Class 9 biology builds on immediately." },
      ],
    },
    approach: {
      heading: "How Class 8 tuition prepares for Class 9",
      intro: "Keep up with Class 8, and quietly pre-teach what Class 9 will assume.",
      steps: [
        { title: "Assess the foundation", description: "Check the Class 6–8 topics that the secondary syllabus depends on." },
        { title: "Close gaps now", description: "Use the no-board-exam year to fix them thoroughly." },
        { title: "Bridge to Class 9", description: "Toward the end of the year, preview Class 9 number systems, polynomials and motion." },
        { title: "Study habits", description: "Build the revision routine secondary classes will need." },
      ],
    },
    examFacts: {
      heading: "Class 8 at a glance",
      facts: [
        { label: "NEP 2020 stage", value: "Middle stage (Classes 6\u20138). Class 8 is its final year" },
        { label: "Board exam", value: "None. Class 8 is assessed by the school" },
        { label: "CBSE / NCERT textbooks", value: "Ganita Prakash (Maths), Curiosity (Science), Exploring Society: India and Beyond (Social Science), Poorvi (English)" },
        { label: "Next year", value: "Class 9 begins the secondary syllabus, restructured by CBSE for 2026-27" },
      ],
      sourceUrl: "https://ncert.nic.in/textbook.php",
      sourceLabel: "NCERT textbooks",
    },
    guide: {
      heading: "Using Class 8 well",
      paragraphs: [
        "Class 8 is often the most valuable tuition year, because it's the last one without board-exam pressure and the topics directly feed the secondary syllabus. A student who goes into Class 9 secure in algebraic identities, exponents and linear equations finds the jump much smaller.",
        "If your child is already doing well, Class 8 tuition can be used to stretch: previewing Class 9 maths, or building the problem-solving habits that the new optional advanced-level Class 9 courses need.",
      ],
    },
    faqs: [
      { question: "Should Class 8 tuition start covering Class 9 topics?", answer: "Toward the end of Class 8, yes, if the Class 8 foundations are secure. Previewing number systems, polynomials and motion makes the start of Class 9 much easier." },
      { question: "What are the hardest Class 8 maths chapters?", answer: "Students most often need help with algebraic expressions and identities, exponents and powers, and forming linear equations from word problems." },
      { question: "Which boards are covered for Class 8?", answer: "CBSE, ICSE, IGCSE, IB and State boards, following the student's own syllabus and textbooks." },
    ],
    keywords: {
      secondary: ["class 8 tuition", "class 8 online classes", "class 8 maths tuition", "class 8 science tuition", "class 8 tutor online"],
      related: [
        { label: "Class 7 online tuition", href: "/online-tuition/class-7" },
        { label: "Class 9 online tuition", href: "/online-tuition/class-9" },
        { label: "Cubes 1 to 20", href: "/learn/maths/cubes-1-to-20" },
        { label: "Square root of 1024", href: "/learn/maths/square-root-of-1024" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
      ],
    },
  },

  "class-9": {
    answer: {
      question: "What's different about Class 9 in 2026-27?",
      answer:
        "Class 9 is the first year of the secondary syllabus that ends in the Class 10 board exam, and for 2026-27 CBSE has restructured it. Class 9 Maths has new chapters such as Sequences and Progressions and Introduction to Probability. Science is regrouped into four units, including a new Earth as a System chapter. CBSE also offers optional Mathematics and Science at Advanced Level courses.",
    },
    charts: [["maths", 9], ["science", 9]],
    syllabus: {
      heading: "The CBSE Class 9 syllabus for 2026-27",
      intro:
        "Both Maths and Science are 80-mark annual papers with 20 marks of internal assessment. The charts show how CBSE has distributed marks in the new structure. ICSE, IGCSE, IB and State-board students follow their own Class 9 syllabus, and sessions follow it.",
    },
    gaps: {
      heading: "Class 9 gaps to close before Class 10",
      intro: "Class 9 content is the base of the Class 10 board paper, so gaps here are expensive.",
      items: [
        { title: "Number system and surds", detail: "Rational and irrational numbers, and rationalising, which Class 10 Real Numbers assumes." },
        { title: "Polynomials and identities", detail: "Factorising and the algebraic identities used in quadratic equations next year." },
        { title: "Geometry proofs", detail: "Congruence theorems and writing a proof step by step, which carries 25 marks in the new Class 9 paper." },
        { title: "Motion graphs", detail: "Reading distance–time and velocity–time graphs, the base for all later mechanics." },
        { title: "Atoms and molecules", detail: "Atomic structure and the mole idea that Class 10 chemistry and Class 11 chemistry rely on." },
        { title: "The new chapters", detail: "Sequences and Progressions, Introduction to Probability and Earth as a System are new, and parents can't lean on older guides for them." },
      ],
    },
    approach: {
      heading: "How Class 9 tuition is planned",
      intro: "Class 9 tuition looks one year ahead: every chapter is taught with Class 10 in mind.",
      steps: [
        { title: "Assessment", description: "Check Class 8 foundations and current Class 9 chapters together." },
        { title: "Weighted plan", description: "Time follows the gaps and the CBSE unit weightage, so Geometry and World of Living get attention in proportion to their marks." },
        { title: "New-syllabus coverage", description: "The new 2026-27 chapters are taught from the current NCERT material." },
        { title: "Board habits", description: "Introduce board-style answer writing and competency-based questions early." },
      ],
    },
    examFacts: {
      heading: "Class 9 at a glance (CBSE 2026-27)",
      facts: [
        { label: "Maths annual paper", value: "80 marks: Number System 7, Algebra 20, Coordinate Geometry 4, Geometry 25, Mensuration 14, Statistics and Probability 10" },
        { label: "Science annual paper", value: "80 marks: World of Living 27, Matter 25, Motion, Force, Work and Sound 23, Earth as a System 5" },
        { label: "Internal assessment", value: "20 marks in each subject" },
        { label: "Optional courses", value: "Mathematics at Advanced Level and Science at Advanced Level" },
      ],
      sourceUrl: CURRICULUM_INDEX_URL,
      sourceLabel: "CBSE Curriculum 2026-27",
    },
    guide: {
      heading: "Should my child take the advanced-level options?",
      paragraphs: [
        "CBSE's optional Mathematics at Advanced Level course covers topics such as sets, logarithms, relations and functions, and combinatorics, and the Science course goes deeper too. They suit students who are already secure in the core syllabus and enjoy the subject. They aren't a fix for gaps, because the core paper still has to be mastered first.",
        "If you're unsure, use the assessment. A student with solid foundations can take on the advanced course with support. A student with gaps in algebra or geometry gets more from closing them first, since the Class 10 board paper builds on the core Class 9 content.",
      ],
    },
    faqs: [
      { question: "Has the Class 9 syllabus changed for 2026-27?", answer: "Yes. CBSE redesigned Class 9 Maths and Science for 2026-27, with new chapters, a new unit grouping in Science, and optional advanced-level courses. Sessions follow the current syllabus." },
      { question: "Is Class 9 harder than Class 10?", answer: "Many students find Class 9 the bigger jump, because it introduces the secondary-level abstraction that Class 10 then extends. That's why closing gaps in Class 9 matters so much." },
      { question: "Which subjects should a Class 9 student prioritise?", answer: "Usually Maths and Science, because Class 10 builds on them directly. But the assessment decides. Some students need English or Social Science help more." },
    ],
    keywords: {
      secondary: ["class 9 tuition", "class 9 online classes", "class 9 maths tuition", "class 9 science tuition", "cbse class 9 new syllabus 2026-27"],
      related: [
        { label: "Class 10 online tuition", href: "/online-tuition/class-10" },
        { label: "Class 8 online tuition", href: "/online-tuition/class-8" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online science tuition", href: "/online-tuition/science" },
        { label: "CBSE online tuition", href: "/online-tuition/cbse" },
      ],
    },
  },

  "class-10": {
    answer: {
      question: "How should a Class 10 student use tuition?",
      answer:
        "A Class 10 student should use tuition to secure the units that carry the most marks, close any Class 9 gaps those units depend on, and practise board-style answers under time. In CBSE Class 10, Algebra (20 marks) and Geometry (15) lead the Maths paper, and Chemical Substances and World of Living (25 each) lead Science. One-to-one tuition puts time where the student is actually losing marks.",
    },
    charts: [["maths", 10], ["science", 10], ["english", 10], ["social-science", 10]],
    syllabus: {
      heading: "The CBSE Class 10 board syllabus, paper by paper",
      intro:
        "Each of the four main Class 10 papers below is 80 marks of theory with 20 marks of internal assessment. The charts show where CBSE puts the marks in 2026-27, which is the most useful single guide to revision priorities. ICSE (Class 10 ICSE exam), IGCSE and State-board students follow their own papers, and sessions follow those instead.",
    },
    gaps: {
      heading: "Class 10 gaps that cost board marks",
      intro: "These gaps show up again and again in Class 10 board preparation.",
      items: [
        { title: "Quadratic equations and polynomials", detail: "Factorising and the quadratic formula. Algebra carries 20 of 80 Maths marks." },
        { title: "Trigonometry", detail: "Ratios, identities and heights and distances, together 12 marks and often a source of lost step marks." },
        { title: "Chemical equations and reactions", detail: "Balancing, reaction types and carbon compounds, across the 25-mark Chemical Substances unit." },
        { title: "Electricity numericals", detail: "Ohm's law, resistance combinations and power in the 13-mark Effects of Current unit." },
        { title: "Literature answers", detail: "Literature is 40 of 80 English marks. Answers that retell instead of analyse lose marks steadily." },
        { title: "Map work in Social Science", detail: "Map-pointing marks in History (2) and Geography (3) are some of the most reliable marks to secure." },
      ],
    },
    approach: {
      heading: "How Class 10 board preparation works 1-to-1",
      intro: "Gap-closing first, then board practice, with the weightage charts deciding the order.",
      steps: [
        { title: "Diagnose", description: "Assess Class 10 chapters and the Class 9 topics they rest on." },
        { title: "Close high-mark gaps first", description: "Prioritise weak areas inside heavy units such as Algebra, Geometry, Chemical Substances and World of Living." },
        { title: "Board-format practice", description: "Competency-based, case-based and long-answer questions in the CBSE format." },
        { title: "Timed papers", description: "Full papers under time, with feedback on presentation and step marks." },
      ],
    },
    examFacts: {
      heading: "Class 10 board papers at a glance (CBSE 2026-27)",
      facts: [
        { label: "Mathematics", value: "80 + 20. Standard (041) or Basic (241). Heaviest unit: Algebra, 20" },
        { label: "Science", value: "80 + 20. Heaviest units: Chemical Substances and World of Living, 25 each" },
        { label: "English Language and Literature", value: "80 + 20. Literature 40, Reading 20, Writing and Grammar 20" },
        { label: "Social Science", value: "80 + 20. History, Geography, Political Science and Economics, 20 each" },
      ],
      sourceUrl: CURRICULUM_INDEX_URL,
      sourceLabel: "CBSE Curriculum 2026-27",
    },
    guide: {
      heading: "A realistic Class 10 plan",
      paragraphs: [
        "The most common Class 10 mistake is spending revision time evenly: an equal number of hours for each chapter, regardless of marks or how well the student already knows it. A better plan weighs two things together, the unit's marks and the student's actual gap in it. A weak chapter inside a 25-mark unit deserves far more time than a strong chapter in a 5-mark unit.",
        "Start early if you can. Gaps take time to close properly, and the months closest to the board exam are best spent on practice papers rather than first-time learning. If your child is behind, a learning-gap assessment gives an honest picture of what can be fixed in the time available.",
      ],
    },
    faqs: [
      { question: "When should Class 10 tuition start?", answer: "Ideally at the start of the year, or in Class 9, so gaps are closed before revision begins. But a focused plan helps at any point. The assessment shows what is realistic in the time left." },
      { question: "Can tuition help choose between Maths Standard and Basic?", answer: "A mentor can give an honest view of the student's current level after the assessment. The choice itself depends on the student's plans for Class 11 and is made with the school." },
      { question: "Does Class 10 tuition cover all subjects?", answer: "Any core subject can be covered, but most students focus on the one or two papers where they're losing the most marks." },
    ],
    keywords: {
      secondary: ["class 10 tuition", "class 10 online classes", "class 10 board exam preparation", "cbse class 10 tuition", "class 10 maths and science tuition"],
      related: [
        { label: "Class 9 online tuition", href: "/online-tuition/class-9" },
        { label: "Class 11 online tuition", href: "/online-tuition/class-11" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online science tuition", href: "/online-tuition/science" },
        { label: "Online English tuition", href: "/online-tuition/english" },
        { label: "Online social science tuition", href: "/online-tuition/social-science" },
      ],
    },
  },

  "class-11": {
    answer: {
      question: "Why do students find Class 11 so hard?",
      answer:
        "Class 11 is the biggest jump in school. After Class 10, Science splits into separate Physics, Chemistry and Biology papers, and Maths moves to functions, trigonometric functions and calculus. Each subject assumes Class 10 is fully secure and adds new tools, such as vectors and calculus, early in the year. Most Class 11 difficulty is a Class 10 gap meeting this jump.",
    },
    charts: [["physics", 11], ["chemistry", 11], ["maths", 11], ["biology", 11]],
    syllabus: {
      heading: "The CBSE Class 11 syllabus, subject by subject",
      intro:
        "Science subjects have a 70-mark theory paper plus 30 marks of practicals. Maths is 80 marks with 20 marks of internal assessment. Class 11 is examined by the school, not the board, but the content is the foundation for both the Class 12 board exam and entrance exams.",
    },
    gaps: {
      heading: "Class 11 gaps we see most",
      intro: "These are the usual pressure points in the first term of Class 11.",
      items: [
        { title: "Vectors in physics", detail: "Components, resolution and vector addition arrive in Motion in a Plane and are used for the rest of mechanics." },
        { title: "Trigonometric functions", detail: "Moving from ratios in a triangle to functions of any angle, a new idea most students find abstract." },
        { title: "Mole concept and stoichiometry", detail: "Some Basic Concepts of Chemistry, the first chapter, underpins every chemistry numerical in both years." },
        { title: "Organic basics", detail: "Hybridisation, inductive and resonance effects in Organic Chemistry: Basic Principles, the 11-mark unit that Class 12 organic chemistry depends on." },
        { title: "Limits and derivatives", detail: "The first calculus, which physics uses for velocity and acceleration almost immediately." },
        { title: "Volume of biology", detail: "Classification and physiology bring a large amount of new terminology at once." },
      ],
    },
    approach: {
      heading: "How Class 11 tuition is organised",
      intro: "Bridge from Class 10 first, then build Class 11 properly, since Class 12 depends on it.",
      steps: [
        { title: "Bridge assessment", description: "Check the Class 10 topics each Class 11 subject assumes." },
        { title: "Teach the new tools", description: "Vectors, trigonometric functions and calculus, taught as tools the science subjects will use." },
        { title: "Subject-by-subject plan", description: "Time follows the student's gaps and each paper's unit weightage." },
        { title: "Entrance-aware practice", description: "For JEE or NEET aspirants, practice extends beyond the board level once concepts are secure." },
      ],
    },
    examFacts: {
      heading: "Class 11 papers at a glance (CBSE 2026-27)",
      facts: [
        { label: "Physics", value: "70 theory + 30 practicals. Heaviest group: Measurement, Kinematics, Laws of Motion, 23" },
        { label: "Chemistry", value: "70 theory + 30 practicals. Heaviest unit: Organic Chemistry: Basic Principles, 11" },
        { label: "Mathematics", value: "80 + 20 internal. Heaviest unit: Algebra, 25" },
        { label: "Biology", value: "70 theory + 30 practicals. Heaviest unit: Human Physiology, 18" },
      ],
      sourceUrl: CURRICULUM_INDEX_URL,
      sourceLabel: "CBSE Curriculum 2026-27",
    },
    guide: {
      heading: "Don't wait for Class 12 to catch up",
      paragraphs: [
        "Because Class 11 is examined by the school, it is tempting to treat it as a lighter year and catch up in Class 12. That rarely works. Class 12 Physics assumes Class 11 mechanics. Class 12 organic chemistry assumes Class 11 organic basics. Class 12 calculus assumes Class 11 limits and functions. A gap carried into Class 12 must be fixed alongside the heaviest board year.",
        "The first term of Class 11 is the single most effective time for 1-to-1 help. If your child's marks fell sharply after Class 10, an assessment will usually show one or two specific tools, such as vectors, trigonometric functions or the mole concept, behind most of the drop.",
      ],
    },
    faqs: [
      { question: "Is Class 11 harder than Class 12?", answer: "Many students find Class 11 harder, because it introduces new tools and a new level of abstraction. Class 12 extends them. Securing Class 11 makes Class 12 noticeably easier." },
      { question: "Can Class 11 tuition support JEE or NEET preparation?", answer: "Yes. Once board-level concepts are secure, sessions can include entrance-style problems in physics, chemistry, maths or biology." },
      { question: "Which streams are covered?", answer: "The core science and maths subjects, plus English and Computer Science. Sessions follow the student's own board syllabus." },
    ],
    keywords: {
      secondary: ["class 11 tuition", "class 11 online classes", "class 11 physics tuition", "class 11 maths tuition", "class 11 chemistry tuition"],
      related: [
        { label: "Class 10 online tuition", href: "/online-tuition/class-10" },
        { label: "Class 12 online tuition", href: "/online-tuition/class-12" },
        { label: "Online physics tuition", href: "/online-tuition/physics" },
        { label: "Online chemistry tuition", href: "/online-tuition/chemistry" },
        { label: "Online computer science tuition", href: "/online-tuition/computer-science" },
      ],
    },
  },

  "class-12": {
    answer: {
      question: "How should Class 12 board preparation be prioritised?",
      answer:
        "Class 12 board preparation should start from the unit weightage and the student's real gaps. In CBSE Class 12 Maths, Calculus alone carries 35 of 80 marks. In Physics, electricity and magnetism carry 33 of 70. In Chemistry, the organic units carry 33 of 70. In Biology, Genetics and Evolution carries 20 of 70. Closing a gap in one of these units moves marks most.",
    },
    charts: [["maths", 12], ["physics", 12], ["chemistry", 12], ["biology", 12]],
    syllabus: {
      heading: "The CBSE Class 12 board syllabus, subject by subject",
      intro:
        "Science papers are 70 marks of theory with 30 marks of practicals. Maths is 80 marks with 20 marks of internal assessment. These are the papers that count for board results and, for many courses, admission criteria. ISC (CISCE), IB Diploma and State-board students follow their own papers, and sessions follow those.",
    },
    gaps: {
      heading: "Class 12 gaps that cost the most",
      intro: "Most Class 12 gaps are really Class 11 gaps resurfacing.",
      items: [
        { title: "Integration techniques", detail: "Substitution, by parts and partial fractions, inside the 35-mark Calculus unit." },
        { title: "Electrostatics and current electricity", detail: "Field, potential and circuits in the first two Physics units, which carry 16 marks together." },
        { title: "Organic conversions", detail: "Multi-step conversions and mechanisms across the five organic units, worth 33 marks together." },
        { title: "Genetics problems", detail: "Inheritance crosses and molecular basis of inheritance in the 20-mark Genetics and Evolution unit." },
        { title: "Ray optics sign conventions", detail: "Mirror and lens formula problems inside the 18-mark EM Waves and Optics group." },
        { title: "Time management", detail: "Knowing the content but not finishing the paper, or losing step marks through rushed presentation." },
      ],
    },
    approach: {
      heading: "How Class 12 tuition is run",
      intro: "Weighted, gap-first, and practice-heavy as the board exam approaches.",
      steps: [
        { title: "Two-year assessment", description: "Check Class 12 chapters and the Class 11 topics underneath them." },
        { title: "Marks-weighted plan", description: "Plan time with each paper's weightage and the student's gaps together." },
        { title: "Practicals and projects", description: "Theory behind practicals, viva preparation and project guidance." },
        { title: "Board and entrance practice", description: "Timed board papers and, where relevant, JEE, NEET or CUET-style questions." },
      ],
    },
    examFacts: {
      heading: "Class 12 board papers at a glance (CBSE 2026-27)",
      facts: [
        { label: "Mathematics", value: "80 + 20 internal. Calculus 35, Vectors and 3D 14, Algebra 10" },
        { label: "Physics", value: "70 + 30 practicals. Heaviest group: EM Waves + Optics, 18" },
        { label: "Chemistry", value: "70 + 30 practicals. Heaviest unit: Electrochemistry, 9. Organic units 33 together" },
        { label: "Biology", value: "70 + 30 practicals. Heaviest unit: Genetics and Evolution, 20" },
      ],
      sourceUrl: CURRICULUM_INDEX_URL,
      sourceLabel: "CBSE Curriculum 2026-27",
    },
    guide: {
      heading: "Balancing boards and entrance exams",
      paragraphs: [
        "Most Class 12 students are preparing for two things at once: board exams and an entrance exam such as JEE, NEET or CUET. The content overlaps heavily, especially for NEET, whose syllabus is built on NCERT Class 11 and 12. Closing board-level gaps first usually helps both, while entrance-level practice without secure concepts helps neither.",
        "If time is short, be honest about priorities. A learning-gap assessment shows which units are close to secure and which need real work. Combined with the weightage charts, that gives a plan that puts each remaining week where it earns the most marks.",
      ],
    },
    faqs: [
      { question: "Is it too late to start tuition in Class 12?", answer: "No, but the plan has to be realistic. The assessment shows which gaps can be closed in the time left, and sessions focus on high-weight units and exam technique." },
      { question: "Does Class 12 tuition cover practical exams?", answer: "Sessions cover the theory behind each practical, reading and recording observations, viva preparation and project guidance. The experiments themselves are done at school." },
      { question: "Can one mentor help with both boards and entrance exams?", answer: "Yes, within a subject. Once board-level concepts are secure, the same mentor moves to entrance-style problems." },
    ],
    keywords: {
      secondary: ["class 12 tuition", "class 12 online classes", "class 12 board exam preparation", "class 12 maths tuition", "class 12 physics chemistry tuition"],
      related: [
        { label: "Class 11 online tuition", href: "/online-tuition/class-11" },
        { label: "Online maths tuition", href: "/online-tuition/maths" },
        { label: "Online physics tuition", href: "/online-tuition/physics" },
        { label: "Online chemistry tuition", href: "/online-tuition/chemistry" },
        { label: "Online biology tuition", href: "/online-tuition/biology" },
        { label: "Online computer science tuition", href: "/online-tuition/computer-science" },
      ],
    },
  },
};

