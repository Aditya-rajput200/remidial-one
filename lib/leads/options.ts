// Option lists for the inline lead form. Kept tiny and separate from the content
// registries so the client bundle doesn't pull in page copy.
export const LEAD_CLASS_OPTIONS = ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

export const LEAD_SUBJECT_OPTIONS = [
  "Maths",
  "Science",
  "Physics",
  "Chemistry",
  "Biology",
  "English",
  "Social Science",
  "Computer Science",
  "All subjects",
] as const;

export const LEAD_BOARD_OPTIONS = ["CBSE", "ICSE"] as const;
