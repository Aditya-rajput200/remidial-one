// Phase 4 of the SEO strategy — local "city" landing pages that capture
// location-qualified online-tuition searches (e.g. "online tuition in Delhi").
// These live at the same /online-tuition/{slug} route as the subject/grade/board
// pages (see lib/content/onlineTuition.ts) but use a richer, locality-aware
// template (app/(marketing)/online-tuition/[slug]/CityTuitionPage.tsx) because
// local-intent searchers care about commute, board coverage in their area, and
// online-vs-home tuition tradeoffs specific to their city. Scaling to more
// cities is just adding another CitySeed below — no new route needed.
//
// Costs are never typed as numbers here. The hourly fees live in /admin/plans
// and reach these pages through `{fee:N}` placeholders (lib/plans/publicPricing.ts
// fillPricing) and the live fee table, so they can't drift.

export type CityPage = {
  slug: string; // path is /online-tuition/{slug}
  kind: "city";
  name: string;
  h1: string;
  navLabel: string;
  title: string;
  metaDescription: string;
  primaryKeyword: string;
  intro: string;
  usp: string;
  localities: string[];
  whyChoose: string[];
  homePoints: string[];
  onlinePoints: string[];
  costInfo: string;
  howToChoose: string[];
  /** Neighbourhoods grouped by zone, for the "areas we teach" block. Online only: no centres or home visits. */
  areas: CityArea[];
  /** Home tutor vs online 1-to-1, row by row (rendered as a comparison table). */
  comparison: { label: string; home: string; online: string }[];
  /** What tuition covers at each stage, with links to the class pages. */
  classBands: { title: string; classes: string; detail: string; links: { label: string; href: string }[] }[];
  faqs: { question: string; answer: string }[];
};

export type CityArea = { zone: string; places: string[] };

type CitySeed = {
  slug: string;
  name: string;
  localities: string[];
  /** Wider list of real neighbourhoods by zone (names only, no claims about them). */
  areas: CityArea[];
  /** One sentence characterising why online tuition fits this city specifically. */
  context: string;
  /**
   * Search-led wording. Keyword research (docs/seo/city-expansion-research.md)
   * found that outside a few metros parents search "home tuition in {city}" /
   * "home tutor in {city}", not "online tuition in {city}". These pages lead
   * with "home tuition … online" and say plainly that there are no home visits.
   */
  focus?: "home-tuition";
  /** Spelling people also type, shown next to the name in the title, e.g. "Gurgaon". */
  alias?: string;
  /** State board(s) named in the meta description, e.g. "Bihar Board (BSEB)". */
  boards?: string;
  /** Exact search phrase the page targets, when it differs from the default. */
  primaryKeyword?: string;
};

const CITY_SEEDS: CitySeed[] = [
  {
    slug: "delhi",
    name: "Delhi",
    localities: ["South Delhi", "Dwarka", "Rohini", "Noida", "Gurgaon/Gurugram", "Greater Noida", "East Delhi"],
    areas: [
      { zone: "South Delhi", places: ["Saket", "Vasant Kunj", "Greater Kailash", "Lajpat Nagar", "Hauz Khas", "Malviya Nagar", "Kalkaji"] },
      { zone: "West Delhi", places: ["Dwarka", "Janakpuri", "Vikaspuri", "Uttam Nagar", "Najafgarh", "Rajouri Garden", "Punjabi Bagh", "Palam"] },
      { zone: "North Delhi", places: ["Rohini", "Pitampura", "Shalimar Bagh", "Model Town", "Mukherjee Nagar", "Ashok Vihar"] },
      { zone: "East Delhi", places: ["Mayur Vihar", "Laxmi Nagar", "Preet Vihar", "Patparganj", "Shahdara", "Vasundhara Enclave"] },
      { zone: "Central Delhi", places: ["Karol Bagh", "Rajinder Nagar", "Patel Nagar", "Paharganj"] },
      { zone: "Delhi NCR", places: ["Noida", "Greater Noida", "Gurugram", "Ghaziabad", "Faridabad"] },
    ],
    context: "Families across the NCR — from South Delhi to Noida and Gurugram — juggle school, activities and long tuition-centre commutes.",
  },
  {
    slug: "mumbai",
    name: "Mumbai",
    localities: ["Andheri", "Bandra", "Powai", "Thane", "Navi Mumbai", "Borivali", "Malad"],
    areas: [
      { zone: "Western suburbs", places: ["Andheri", "Bandra", "Juhu", "Goregaon", "Malad", "Kandivali", "Borivali", "Santacruz"] },
      { zone: "Central and harbour suburbs", places: ["Powai", "Ghatkopar", "Vikhroli", "Mulund", "Chembur", "Kurla"] },
      { zone: "South and central Mumbai", places: ["Colaba", "Malabar Hill", "Worli", "Dadar", "Parel", "Matunga"] },
      { zone: "Mumbai Metropolitan Region", places: ["Thane", "Navi Mumbai", "Kalyan", "Dombivli", "Mira Road", "Vasai-Virar"] },
    ],
    context: "With commute times among the longest of any Indian city, a mentor who comes to you online saves real hours every week.",
  },
  {
    slug: "bengaluru",
    name: "Bengaluru",
    // "online tuition in bangalore" is ~2,900 searches/month (Semrush, Dec 2026); "bengaluru" spellings are far lower.
    alias: "Bangalore",
    primaryKeyword: "online tuition in Bangalore",
    localities: ["Whitefield", "Koramangala", "HSR Layout", "Electronic City", "Indiranagar", "Jayanagar"],
    areas: [
      { zone: "East Bengaluru", places: ["Whitefield", "Indiranagar", "Marathahalli", "KR Puram", "Bellandur", "Sarjapur Road"] },
      { zone: "South Bengaluru", places: ["Koramangala", "HSR Layout", "Jayanagar", "JP Nagar", "BTM Layout", "Bannerghatta Road", "Electronic City"] },
      { zone: "North Bengaluru", places: ["Hebbal", "Yelahanka", "RT Nagar", "Thanisandra", "Hennur"] },
      { zone: "West Bengaluru", places: ["Rajajinagar", "Malleshwaram", "Vijayanagar", "Basaveshwaranagar", "Kengeri"] },
    ],
    context: "In a city built around IT-hour schedules and long cross-town commutes, sessions that need no travel fit real family routines.",
  },
  {
    slug: "hyderabad",
    name: "Hyderabad",
    localities: ["Gachibowli", "Banjara Hills", "Kukatpally", "Secunderabad", "Madhapur", "Hitech City"],
    areas: [
      { zone: "IT corridor", places: ["Gachibowli", "Madhapur", "Hitech City", "Kondapur", "Nanakramguda", "Manikonda"] },
      { zone: "Central Hyderabad", places: ["Banjara Hills", "Jubilee Hills", "Ameerpet", "Begumpet", "Somajiguda", "Himayatnagar"] },
      { zone: "North-west", places: ["Kukatpally", "Miyapur", "Bachupally", "Nizampet"] },
      { zone: "Secunderabad and east", places: ["Secunderabad", "Alwal", "Kompally", "Uppal", "LB Nagar", "Dilsukhnagar"] },
    ],
    context: "As Hyderabad's tech and pharma families juggle demanding work hours, online sessions fit around the household's actual schedule.",
  },
  {
    slug: "chennai",
    name: "Chennai",
    localities: ["Adyar", "Anna Nagar", "T Nagar", "Velachery", "OMR", "Porur"],
    areas: [
      { zone: "South Chennai", places: ["Adyar", "Besant Nagar", "Mylapore", "Velachery", "Tambaram", "Chromepet"] },
      { zone: "OMR and ECR", places: ["Sholinganallur", "Thoraipakkam", "Perungudi", "Navalur", "Siruseri", "Neelankarai"] },
      { zone: "Central and west", places: ["Anna Nagar", "T Nagar", "Kodambakkam", "Vadapalani", "Ashok Nagar", "Porur"] },
      { zone: "North Chennai", places: ["Perambur", "Kolathur", "Ambattur", "Madhavaram"] },
    ],
    context: "From OMR to Anna Nagar, Chennai families can choose a mentor by fit and board — not by who happens to live nearby.",
  },
  {
    slug: "kolkata",
    name: "Kolkata",
    localities: ["Salt Lake", "New Town", "Behala", "Howrah", "Park Street area", "Rajarhat"],
    areas: [
      { zone: "Salt Lake and New Town", places: ["Salt Lake", "New Town", "Rajarhat", "Baguiati", "Kestopur"] },
      { zone: "South Kolkata", places: ["Behala", "Tollygunge", "Jadavpur", "Garia", "Ballygunge", "Alipore"] },
      { zone: "Central and north Kolkata", places: ["Park Street area", "Shyambazar", "Dum Dum", "Baranagar", "Ultadanga"] },
      { zone: "Across the Hooghly", places: ["Howrah", "Bally", "Serampore"] },
    ],
    context: "Across South Kolkata, Salt Lake and New Town, a good mentor is no longer limited by which neighbourhood they live in.",
  },
  {
    slug: "pune",
    name: "Pune",
    localities: ["Kothrud", "Hinjewadi", "Viman Nagar", "Baner", "Wakad", "Aundh"],
    areas: [
      { zone: "West Pune", places: ["Kothrud", "Baner", "Aundh", "Pashan", "Bavdhan", "Warje"] },
      { zone: "Hinjewadi and Pimpri-Chinchwad", places: ["Hinjewadi", "Wakad", "Pimple Saudagar", "Pimpri", "Chinchwad", "Nigdi"] },
      { zone: "East Pune", places: ["Viman Nagar", "Kharadi", "Kalyani Nagar", "Wagholi", "Hadapsar", "Magarpatta"] },
      { zone: "Central Pune", places: ["Shivajinagar", "Deccan", "Camp", "Sadashiv Peth"] },
    ],
    context: "With IT and education hubs spread across Hinjewadi, Baner and Kothrud, online tuition removes the cross-city commute entirely.",
  },
  {
    slug: "ahmedabad",
    name: "Ahmedabad",
    localities: ["Satellite", "Vastrapur", "Bopal", "Navrangpura", "SG Highway", "Maninagar"],
    areas: [
      { zone: "West Ahmedabad", places: ["Satellite", "Vastrapur", "Bodakdev", "Prahlad Nagar", "Thaltej", "Navrangpura", "Paldi"] },
      { zone: "SG Highway and beyond", places: ["SG Highway", "Bopal", "South Bopal", "Shela", "Gota", "Chandkheda"] },
      { zone: "East Ahmedabad", places: ["Maninagar", "Naroda", "Nikol", "Bapunagar", "Vastral"] },
      { zone: "Gandhinagar", places: ["Gandhinagar", "Kudasan", "Sargasan"] },
    ],
    context: "From Satellite to Vastrapur and the SG Highway corridor, Ahmedabad families get the same mentor quality without needing a home visit.",
  },

  // --- Batch 1 (Dec 2026): Tier-2 cities ranked by "home tuition / home tutor in {city}" searches ---
  {
    slug: "patna",
    name: "Patna",
    focus: "home-tuition",
    boards: "Bihar Board (BSEB)",
    localities: ["Boring Road", "Kankarbagh", "Patliputra Colony", "Rajendra Nagar", "Bailey Road", "Danapur"],
    areas: [
      { zone: "Central Patna", places: ["Boring Road", "Bailey Road", "Fraser Road", "Gandhi Maidan area", "Exhibition Road", "Gardanibagh"] },
      { zone: "West Patna", places: ["Patliputra Colony", "Rajeev Nagar", "Ashiana Nagar", "Saguna More", "Danapur", "Khagaul"] },
      { zone: "South and east Patna", places: ["Kankarbagh", "Rajendra Nagar", "Anisabad", "Bypass Road", "Phulwari Sharif", "Patna City"] },
      { zone: "Across Bihar", places: ["Muzaffarpur", "Gaya", "Bhagalpur", "Darbhanga", "Samastipur", "Begusarai"] },
    ],
    context: "Many Patna families look for a good home tutor in maths and science for the Matric and Intermediate years, and the best ones are rarely free in your part of town at the hour you need.",
  },
  {
    slug: "lucknow",
    name: "Lucknow",
    focus: "home-tuition",
    boards: "UP Board, ISC",
    localities: ["Gomti Nagar", "Indira Nagar", "Aliganj", "Aashiana", "Alambagh", "Jankipuram"],
    areas: [
      { zone: "East Lucknow", places: ["Gomti Nagar", "Gomti Nagar Extension", "Indira Nagar", "Chinhat", "Faizabad Road", "Mahanagar"] },
      { zone: "North Lucknow", places: ["Aliganj", "Jankipuram", "Vikas Nagar", "Kapoorthala", "Sitapur Road"] },
      { zone: "South Lucknow", places: ["Aashiana", "Sushant Golf City", "Vrindavan Yojana", "Telibagh", "Kanpur Road"] },
      { zone: "Central and west", places: ["Hazratganj", "Lalbagh", "Alambagh", "Rajajipuram", "Charbagh", "Aminabad"] },
    ],
    context: "Lucknow has a large number of ICSE and ISC schools alongside CBSE and the UP Board, so a tutor has to know the student's exact board, not just the subject.",
  },
  {
    slug: "kanpur",
    name: "Kanpur",
    focus: "home-tuition",
    boards: "UP Board",
    localities: ["Swaroop Nagar", "Kakadeo", "Kidwai Nagar", "Kalyanpur", "Civil Lines", "Govind Nagar"],
    areas: [
      { zone: "Central Kanpur", places: ["Civil Lines", "Swaroop Nagar", "Tilak Nagar", "Arya Nagar", "Mall Road", "Parade"] },
      { zone: "South Kanpur", places: ["Kidwai Nagar", "Govind Nagar", "Barra", "Shyam Nagar", "Juhi", "Naubasta"] },
      { zone: "West and north", places: ["Kakadeo", "Kalyanpur", "Rawatpur", "Panki", "Vikas Nagar", "Nawabganj"] },
      { zone: "East Kanpur", places: ["Jajmau", "Lal Bangla", "Chakeri", "Harjinder Nagar"] },
    ],
    context: "Kanpur families often want serious maths and science support from Class 9 onwards, and a mentor online can be chosen for the subject and board rather than for distance from Kakadeo or Kidwai Nagar.",
  },
  {
    slug: "noida",
    name: "Noida",
    focus: "home-tuition",
    boards: "CBSE, ICSE",
    localities: ["Sector 50", "Sector 62", "Sector 137", "Noida Extension", "Greater Noida", "Sector 76"],
    areas: [
      { zone: "Central Noida", places: ["Sector 15", "Sector 18", "Sector 27", "Sector 34", "Sector 50", "Sector 62"] },
      { zone: "Noida Expressway", places: ["Sector 93", "Sector 104", "Sector 128", "Sector 137", "Sector 143", "Sector 150"] },
      { zone: "Sectors 70–80", places: ["Sector 70", "Sector 74", "Sector 75", "Sector 76", "Sector 77", "Sector 78"] },
      { zone: "Noida Extension and Greater Noida", places: ["Greater Noida West", "Gaur City", "Greater Noida", "Pari Chowk", "Alpha", "Omicron"] },
    ],
    context: "In high-rise Noida, a home tutor usually has to cross several sectors in evening traffic and clear society gate entry; online, the session starts on time with no visitor pass.",
  },
  {
    slug: "jaipur",
    name: "Jaipur",
    focus: "home-tuition",
    boards: "Rajasthan Board (RBSE)",
    localities: ["Malviya Nagar", "Mansarovar", "Vaishali Nagar", "C-Scheme", "Jagatpura", "Vidhyadhar Nagar"],
    areas: [
      { zone: "South Jaipur", places: ["Malviya Nagar", "Mansarovar", "Jagatpura", "Pratap Nagar", "Sanganer", "Tonk Road"] },
      { zone: "West Jaipur", places: ["Vaishali Nagar", "Ajmer Road", "Sodala", "Shyam Nagar", "Gandhi Path", "Nirman Nagar"] },
      { zone: "Central Jaipur", places: ["C-Scheme", "Raja Park", "Bani Park", "Civil Lines", "Adarsh Nagar", "Tilak Nagar"] },
      { zone: "North Jaipur", places: ["Vidhyadhar Nagar", "Jhotwara", "Murlipura", "Sikar Road", "Shastri Nagar"] },
    ],
    context: "Jaipur has both a large RBSE system and many CBSE schools, and families from Mansarovar to Vidhyadhar Nagar want a tutor who matches the student's board and medium.",
  },
  {
    slug: "indore",
    name: "Indore",
    focus: "home-tuition",
    boards: "MP Board (MPBSE)",
    localities: ["Vijay Nagar", "Palasia", "Bhawarkua", "Rau", "Annapurna", "Nipania"],
    areas: [
      { zone: "East Indore", places: ["Vijay Nagar", "Scheme 54", "Scheme 78", "Nipania", "Bicholi Mardana", "MR 10"] },
      { zone: "Central Indore", places: ["Palasia", "South Tukoganj", "Old Palasia", "Sapna Sangeeta", "Rajwada area"] },
      { zone: "South and west", places: ["Bhawarkua", "Rau", "Rajendra Nagar", "Annapurna", "Sudama Nagar", "Dwarkapuri"] },
      { zone: "Super Corridor and north", places: ["Super Corridor", "Aerodrome Road", "Banganga", "Khajrana"] },
    ],
    context: "Indore students on the MP Board and CBSE often add coaching from Class 9, and one-to-one online sessions fit around school and coaching without another cross-city ride.",
  },
  {
    slug: "chandigarh",
    name: "Chandigarh",
    focus: "home-tuition",
    boards: "CBSE, PSEB (Mohali), BSEH (Panchkula)",
    localities: ["Chandigarh sectors", "Mohali", "Panchkula", "Zirakpur", "Kharar", "Manimajra"],
    areas: [
      { zone: "Chandigarh", places: ["Sector 8", "Sector 15", "Sector 22", "Sector 35", "Sector 44", "Manimajra"] },
      { zone: "Mohali (SAS Nagar)", places: ["Phase 3B2", "Phase 7", "Phase 10", "Sector 70", "Sector 80", "Aerocity"] },
      { zone: "Panchkula", places: ["Sector 5", "Sector 9", "Sector 12", "Sector 20", "Sector 21", "Pinjore"] },
      { zone: "Around the tricity", places: ["Zirakpur", "Kharar", "New Chandigarh", "Dera Bassi"] },
    ],
    context: "The tricity spans three administrations and three state boards, so families in Chandigarh, Mohali and Panchkula need a mentor who teaches to the right syllabus.",
  },
  {
    slug: "dehradun",
    name: "Dehradun",
    focus: "home-tuition",
    boards: "Uttarakhand Board (UBSE)",
    localities: ["Rajpur Road", "Vasant Vihar", "Prem Nagar", "Clement Town", "Ballupur", "Sahastradhara Road"],
    areas: [
      { zone: "North Dehradun", places: ["Rajpur Road", "Jakhan", "Sahastradhara Road", "Doon Vihar", "Kishanpur"] },
      { zone: "West Dehradun", places: ["Vasant Vihar", "Ballupur", "Indira Nagar", "Prem Nagar", "GMS Road", "Kaulagarh"] },
      { zone: "Central and south", places: ["Dalanwala", "Karanpur", "Race Course", "Clement Town", "Dharampur", "Mothrowala"] },
      { zone: "East and outskirts", places: ["Raipur Road", "Nehru Colony", "Ajabpur", "Doiwala", "Rishikesh Road"] },
    ],
    context: "Dehradun's well-known schools set a high bar, and with hilly roads and rain cutting into travel time, a home tutor's commute is often the first thing to slip.",
  },
  {
    slug: "ranchi",
    name: "Ranchi",
    focus: "home-tuition",
    boards: "Jharkhand Board (JAC)",
    localities: ["Harmu", "Morabadi", "Lalpur", "Bariatu", "Doranda", "Kanke Road"],
    areas: [
      { zone: "Central Ranchi", places: ["Lalpur", "Main Road", "Kokar", "Ashok Nagar", "Harmu", "Argora"] },
      { zone: "North Ranchi", places: ["Morabadi", "Bariatu", "Kanke Road", "Booty More", "Ratu Road"] },
      { zone: "South Ranchi", places: ["Doranda", "Hinoo", "Dhurwa", "Hatia", "Namkum"] },
    ],
    context: "Ranchi families often want help with both JAC and CBSE syllabuses in maths and science, and online sessions remove the need for a tutor who lives nearby.",
  },
  {
    slug: "bhopal",
    name: "Bhopal",
    focus: "home-tuition",
    boards: "MP Board (MPBSE)",
    localities: ["Arera Colony", "MP Nagar", "Kolar Road", "Shahpura", "Awadhpuri", "Bairagarh"],
    areas: [
      { zone: "Central Bhopal", places: ["MP Nagar", "Arera Colony", "TT Nagar", "Shivaji Nagar", "Habibganj area", "Char Imli"] },
      { zone: "South Bhopal", places: ["Kolar Road", "Shahpura", "Bawadiya Kalan", "Danish Kunj", "Chuna Bhatti"] },
      { zone: "East Bhopal", places: ["Awadhpuri", "Piplani", "BHEL", "Ayodhya Bypass", "Govindpura", "Narmadapuram Road"] },
      { zone: "Old city and west", places: ["Lalghati", "Bairagarh", "Karond", "Idgah Hills", "Kohefiza"] },
    ],
    context: "Bhopal is home to the MP Board itself, and its students split between MPBSE and CBSE schools, so the first question for any tutor is which syllabus the child follows.",
  },
  {
    slug: "gurugram",
    name: "Gurugram",
    alias: "Gurgaon",
    focus: "home-tuition",
    boards: "CBSE, ICSE, IB, IGCSE",
    localities: ["DLF Phases", "Sohna Road", "Golf Course Road", "South City", "Sushant Lok", "Dwarka Expressway"],
    areas: [
      { zone: "DLF and Golf Course Road", places: ["DLF Phase 1", "DLF Phase 3", "DLF Phase 5", "Golf Course Road", "Sector 42", "Sector 54"] },
      { zone: "Sohna Road and South City", places: ["Sohna Road", "South City 1", "South City 2", "Sushant Lok", "Sector 49", "Sector 57"] },
      { zone: "New Gurugram", places: ["Golf Course Extension Road", "Sector 65", "Sector 67", "Sector 82", "Sector 84", "Sector 86"] },
      { zone: "Dwarka Expressway and Palam Vihar", places: ["Sector 102", "Sector 106", "Sector 109", "Sector 113", "Palam Vihar"] },
    ],
    context: "Gurugram has one of the widest mixes of boards in the country, including IB and IGCSE, and its traffic makes a fixed home-tutor slot hard to keep.",
  },
  {
    slug: "ghaziabad",
    name: "Ghaziabad",
    focus: "home-tuition",
    boards: "UP Board, CBSE",
    localities: ["Indirapuram", "Vaishali", "Vasundhara", "Raj Nagar Extension", "Crossings Republik", "Kaushambi"],
    areas: [
      { zone: "Trans-Hindon", places: ["Indirapuram", "Vaishali", "Vasundhara", "Kaushambi", "Shipra Suncity", "Ahinsa Khand"] },
      { zone: "Central Ghaziabad", places: ["Raj Nagar", "Kavi Nagar", "Shastri Nagar", "Nehru Nagar", "Gandhi Nagar", "Lohia Nagar"] },
      { zone: "Raj Nagar Extension and NH-24", places: ["Raj Nagar Extension", "Crossings Republik", "Siddharth Vihar", "Pratap Vihar", "Govindpuram"] },
      { zone: "North and east", places: ["Mohan Nagar", "Sahibabad", "Loni", "Modinagar"] },
    ],
    context: "Ghaziabad's big housing societies, from Indirapuram to Raj Nagar Extension, mean a home tutor spends much of the evening in traffic, while an online mentor is a click away.",
  },
  {
    slug: "bhubaneswar",
    name: "Bhubaneswar",
    focus: "home-tuition",
    boards: "BSE Odisha, CHSE",
    localities: ["Saheed Nagar", "Patia", "Chandrasekharpur", "Nayapalli", "Khandagiri", "Old Town"],
    areas: [
      { zone: "North Bhubaneswar", places: ["Patia", "Chandrasekharpur", "Nandankanan Road", "Raghunathpur", "Damana"] },
      { zone: "Central Bhubaneswar", places: ["Saheed Nagar", "Jaydev Vihar", "Nayapalli", "Satya Nagar", "Unit 4", "Bapuji Nagar"] },
      { zone: "South and west", places: ["Khandagiri", "Patrapada", "Pokhariput", "Old Town", "Kalinga Nagar", "Jagamara"] },
      { zone: "Cuttack", places: ["Cuttack", "CDA Sector 6", "Bidanasi", "Link Road"] },
    ],
    context: "Bhubaneswar students move between BSE Odisha, CHSE and CBSE systems at Class 10 and 11, and a mentor who knows both sides of that switch saves a year of confusion.",
  },
  {
    slug: "jabalpur",
    name: "Jabalpur",
    focus: "home-tuition",
    boards: "MP Board (MPBSE)",
    localities: ["Napier Town", "Wright Town", "Vijay Nagar", "Civil Lines", "Madan Mahal", "Adhartal"],
    areas: [
      { zone: "Central Jabalpur", places: ["Napier Town", "Wright Town", "Civil Lines", "Sadar", "Russel Chowk"] },
      { zone: "West Jabalpur", places: ["Vijay Nagar", "Madan Mahal", "Gwarighat", "Garha", "Tilwara Road"] },
      { zone: "North and east", places: ["Adhartal", "Ranjhi", "Gohalpur", "Khamaria", "Ghamapur"] },
    ],
    context: "In Jabalpur, the choice of an experienced maths or science tutor is limited by who lives nearby; online, the mentor is chosen for the subject and the MP Board or CBSE syllabus.",
  },
  {
    slug: "raipur",
    name: "Raipur",
    focus: "home-tuition",
    boards: "Chhattisgarh Board (CGBSE)",
    localities: ["Shankar Nagar", "Telibandha", "Pandri", "Devendra Nagar", "Mowa", "Naya Raipur"],
    areas: [
      { zone: "Central Raipur", places: ["Shankar Nagar", "Civil Lines", "Pandri", "Devendra Nagar", "Fafadih", "Byron Bazar"] },
      { zone: "East and VIP Road", places: ["Telibandha", "VIP Road", "Amlidih", "Lalpur", "Labhandih"] },
      { zone: "North and west", places: ["Mowa", "Tatibandh", "Gudhiyari", "Saddu", "Avanti Vihar"] },
      { zone: "Naya Raipur and Durg-Bhilai", places: ["Naya Raipur (Atal Nagar)", "Bhilai", "Durg", "Kumhari"] },
    ],
    context: "From Raipur to Bhilai and Durg, families on CGBSE and CBSE want the same thing from a tutor: someone who teaches to the right board, every week, on time.",
  },
];

function headline(seed: CitySeed) {
  const { name, alias } = seed;
  if (seed.focus === "home-tuition") {
    // The alias goes first when it is the spelling people search (Gurgaon > Gurugram).
    // CTR: keyword first, then the live fee as the hook ({price} is filled from /admin/plans).
    const title = `Home Tuition in ${alias ?? name}: Online Tutor {price}`;
    const boards = seed.boards && !/CBSE/.test(seed.boards) ? `${seed.boards}, CBSE & ICSE` : seed.boards ?? "CBSE & ICSE";
    return {
      h1: `Online Home Tuition in ${name}: a 1-to-1 Tutor Without the Travel`,
      title,
      metaDescription: `Need a home tutor in ${alias ?? name}? Learn 1-to-1, live online: Classes 3–12, ${boards}. Fees {price}. Free gap assessment.`,
      primaryKeyword: seed.primaryKeyword ?? `home tuition in ${name}`,
      lead: `Parents in ${name} usually search for a home tutor. Remedial One is the online version of that: one student, one mentor, live, from home, with no tutor travelling to the house.`,
    };
  }
  const shown = alias ? `${alias} (${name})` : name;
  return {
    h1: `Online Tuition Classes in ${shown}: a Personal Mentor, No Commute`,
    // Bangalore's search is "online tuition in bangalore", so it drops "classes".
    title: alias ? `Online Tuition in ${alias}: 1-to-1 Tutor {price}` : `Online Tuition Classes in ${name}: 1-to-1 {price}`,
    metaDescription: `Online tuition in ${alias ?? name}: a personal 1-to-1 tutor for CBSE, ICSE, IGCSE, IB or State boards, Classes 3–12. Fees {price}. Free gap assessment.`,
    primaryKeyword: seed.primaryKeyword ?? `online tuition in ${name}`,
    lead: "",
  };
}

function buildCityPage(seed: CitySeed): CityPage {
  const { name, localities, areas, context } = seed;
  const localityList = localities.join(", ");
  const zoneList = areas.map((a) => a.zone).join(", ");
  const head = headline(seed);

  return {
    slug: seed.slug,
    kind: "city",
    name,
    navLabel: name,
    h1: head.h1,
    title: head.title,
    metaDescription: head.metaDescription,
    primaryKeyword: head.primaryKeyword,
    intro: `${head.lead ? head.lead + " " : ""}${context} Sessions are 1-to-1 and live, and every plan starts from a learning-gap assessment matched to the student's own board.`,
    usp: `Online tuition for ${name} students on CBSE, ICSE, IGCSE, IB and the state board, with one mentor per student.`,
    localities,
    areas,
    comparison: [
      { label: "Choice of tutor", home: `Only tutors who can travel to your part of ${name}`, online: "Matched by subject, board and the student's gaps, from a wider pool of mentors" },
      { label: "Travel and timing", home: `Sessions depend on the tutor's commute and ${name} traffic`, online: "No travel; the same weekly slot is kept from home" },
      { label: "Board fit", home: "Depends on which nearby tutor is available", online: "Mentor chosen for CBSE, ICSE, IGCSE, IB or the state board" },
      { label: "Teaching tools", home: "Notebook and textbook at the table", online: "Live video, a shared whiteboard and notes shared after class" },
      { label: "Progress tracking", home: "Usually verbal updates", online: "Chapter-level progress the parent can see on their dashboard" },
      { label: "Cost", home: "Hourly fee, often with a travel charge", online: "Published hourly fee, no travel charge" },
      { label: "Best for", home: "Students who need a person physically present to stay focused", online: "Students who can sit at a laptop or tablet for a focused hour" },
    ],
    classBands: [
      { title: "Primary foundation", classes: "Classes 3–5", detail: "Reading, writing, number sense and arithmetic, English and EVS, so basics are secure before middle school.", links: [{ label: "Class 5", href: "/online-tuition/class-5" }] },
      { title: "Middle school", classes: "Classes 6–8", detail: "Maths, science, English and social science, closing concept gaps before the jump in difficulty in Class 9.", links: [{ label: "Class 6", href: "/online-tuition/class-6" }, { label: "Class 7", href: "/online-tuition/class-7" }, { label: "Class 8", href: "/online-tuition/class-8" }] },
      { title: "Board years", classes: "Classes 9–10", detail: "The full board syllabus with chapter tests, past papers and answer-writing practice for the Class 10 board exam.", links: [{ label: "Class 9", href: "/online-tuition/class-9" }, { label: "Class 10", href: "/online-tuition/class-10" }] },
      { title: "Senior secondary", classes: "Classes 11–12", detail: "Physics, Chemistry, Maths, Biology, Computer Science and English for the Class 12 board, with concept practice that also supports entrance-exam preparation.", links: [{ label: "Class 11", href: "/online-tuition/class-11" }, { label: "Class 12", href: "/online-tuition/class-12" }] },
    ],
    whyChoose: [
      context,
      "A mentor matched to your child's exact board — CBSE, ICSE, IGCSE, IB or State — and class",
      "A learning-gap assessment before the first session, so time isn't spent re-teaching what's already known",
      "No batch, no shared pace — every session belongs to the student alone",
    ],
    homePoints: [
      `Limited to tutors who can physically reach you in ${name}`,
      `Session quality can be affected by ${name} traffic, weather and commute time`,
      "A smaller pool of mentors to choose from, since reach is limited by geography",
      "Often includes a travel or conveyance charge",
    ],
    onlinePoints: [
      "Matched with the right mentor for your board and class, from a much wider pool",
      `Same mentor, same time, every week — unaffected by traffic in ${name}`,
      "Choice driven by fit and expertise, not just who lives nearby",
      "No travel charge built into the session",
    ],
    costInfo: `Online tuition fees in ${name} vary by class, board, subject and how many sessions a week a student takes — there's no single number that applies to everyone. A Class 5 student taking one weekly session costs differently from a Class 12 student preparing for boards across three subjects. Remedial One publishes a per-hour fee for each class, so the monthly cost is simply the hourly fee times the hours booked; a free counselling call helps decide how many hours are worth booking.`,
    howToChoose: [
      "Ask whether teaching is genuinely 1-to-1, or a small batch marketed as personal attention",
      "Check if sessions start with a real assessment of what the student already knows",
      "Confirm mentor experience with your specific board — CBSE, ICSE, IGCSE, IB or State — not just the subject in general",
      "Look for chapter- and topic-level progress tracking, not just attendance updates",
      `Make sure scheduling works around your family's routine in ${name}, not a fixed batch timetable`,
    ],
    faqs: [
      {
        question: `Is online tuition available in ${name} for all classes and boards?`,
        answer: `Yes — Classes 3 to 12, across CBSE, ICSE, IGCSE, IB and State boards, with a mentor matched to your child's exact syllabus.`,
      },
      {
        question: `Is online tuition better than home tuition in ${name}?`,
        answer: `It depends on what a family values. Online tuition removes commute time and widens the pool of mentors available to you in ${name}; some families still prefer a tutor physically at home. The comparison above covers the practical tradeoffs.`,
      },
      {
        question: `How much does online tuition cost in ${name}?`,
        answer: `Fees are per hour and depend on the class: Classes 3–5 {fee:4}; Classes 6–8 {fee:7}; Classes 9–10 {fee:9}; Classes 11–12 {fee:11}. There's no travel charge, and the counselling call and assessment are free.`,
      },
      {
        question: `Do you cover areas like ${localities[0]} and ${localities[1]} in ${name}?`,
        answer: `Yes. Classes are live online, so they work the same anywhere a student has a stable connection: ${localityList}, and every other part of ${name} (${zoneList}).`,
      },
      {
        question: `Do you offer home tuition in ${name}, with a tutor visiting the house?`,
        answer: `No. Remedial One teaches one-to-one online only, so there are no home visits and no tuition centre in ${name}. The session is still one student and one mentor, live, with a shared whiteboard, and many families use it in place of a home tutor because there's no travel and a wider choice of mentors.`,
      },
      {
        question: `How are tutors chosen for students in ${name}?`,
        answer: "Every mentor clears an application and subject check, an interview, a scored demo lesson and a technology check, and is then verified by the academic team before being matched with any student. Parents see the mentor teach in a demo class before choosing a plan, and can ask for a different mentor at any time.",
      },
      {
        question: "What timings are available for online classes?",
        answer: "The weekly slot is agreed with the family during the counselling call, around school hours. The student then keeps the same mentor and the same slot each week. If the school timetable changes, a new slot can be agreed.",
      },
      {
        question: "What does my child need for online tuition?",
        answer: "A laptop or tablet with a camera and microphone, a stable internet connection and a quiet place to sit. Headphones help. Sessions run in the browser with a shared whiteboard, so no special software is needed.",
      },
    ],
  };
}

export const cityPages: CityPage[] = CITY_SEEDS.map(buildCityPage);

export function getCityPage(slug: string): CityPage | undefined {
  return cityPages.find((c) => c.slug === slug);
}
