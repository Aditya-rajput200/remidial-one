import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  canonicalSubjectSlug,
  normalizeSyllabus,
  syllabusCsvToFiles,
  syllabusFileSchema,
  syllabusToCsvRows,
  SYLLABUS_CSV_COLUMNS,
} from "@/lib/curriculum/syllabusFile";
import { parseCsv, toCsv } from "@/lib/questionbank/csv";

describe("syllabus file format", () => {
  it("normalizes duplicate topic/subtopic names within a chapter (Topic is unique per chapter)", () => {
    const { syllabus, warnings } = normalizeSyllabus({
      classLevel: 6,
      subject: "maths",
      chapters: [
        { name: "Fractions", topics: ["Equivalent fractions", { name: "Comparing", subtopics: ["Equivalent fractions"] }] },
        { name: "Fractions", topics: ["dup chapter"] },
      ],
    });
    expect(syllabus.chapters).toHaveLength(1);
    expect(syllabus.chapters[0].topics[1].subtopics[0].name).toBe("Equivalent fractions (Comparing)");
    expect(warnings.length).toBe(2);
  });

  it("maps subject aliases", () => {
    expect(canonicalSubjectSlug("Maths")).toBe("mathematics");
    expect(canonicalSubjectSlug("The World Around Us")).toBe("evs");
    expect(canonicalSubjectSlug("Business Studies")).toBe("business-studies");
  });

  it("round-trips through CSV", () => {
    const file = syllabusFileSchema.parse({
      board: "CBSE",
      academicYear: "2026-27",
      syllabi: [
        {
          classLevel: 7,
          subject: "science",
          chapters: [
            { name: "Heat", topics: ["Conduction", { name: "Convection", subtopics: ["Sea breeze"], objectives: ["Explain convection currents"] }] },
            { name: "Light", topics: [] },
          ],
        },
      ],
    });
    const rows = [[...SYLLABUS_CSV_COLUMNS], ...syllabusToCsvRows("CBSE", "2026-27", normalizeSyllabus(file.syllabi[0]).syllabus)];
    const { files, errors } = syllabusCsvToFiles(parseCsv(toCsv(rows)));
    expect(errors).toEqual([]);
    const back = normalizeSyllabus(syllabusFileSchema.parse(files[0]).syllabi[0]).syllabus;
    expect(back.chapters.map((c) => c.name)).toEqual(["Heat", "Light"]);
    expect(back.chapters[0].topics.map((t) => t.name)).toEqual(["Conduction", "Convection"]);
    expect(back.chapters[0].topics[1].subtopics[0].name).toBe("Sea breeze");
    expect(back.chapters[0].topics[1].objectives).toEqual(["Explain convection currents"]);
  });

  it("reports CSV rows missing required cells", () => {
    const { errors } = syllabusCsvToFiles(parseCsv("board,class,subject,academicYear,chapter\nCBSE,6,maths,2026-27,\n"));
    expect(errors[0]).toMatch(/Row 2/);
  });

  it("every bundled CBSE 2026-27 data file is valid and covers Classes 3–12", () => {
    const dir = path.resolve(__dirname, "../../../prisma/data/syllabus/cbse-2026-27");
    const classes = new Set<number>();
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
      const parsed = syllabusFileSchema.safeParse(JSON.parse(readFileSync(path.join(dir, f), "utf8")));
      expect(parsed.success, `${f}: ${parsed.success ? "" : JSON.stringify(parsed.error.issues.slice(0, 3))}`).toBe(true);
      if (parsed.success) {
        for (const s of parsed.data.syllabi) {
          classes.add(s.classLevel);
          expect(s.chapters.every((c) => c.topics.length > 0), `${f} class ${s.classLevel} ${s.subject}: a chapter has no topics`).toBe(true);
          expect(normalizeSyllabus(s).warnings, `${f} class ${s.classLevel} ${s.subject}`).toEqual([]);
        }
      }
    }
    expect([...classes].sort((a, b) => a - b)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});
