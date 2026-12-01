import { describe, expect, it } from "vitest";
import { formatStudentCode, parseStudentCodeQuery } from "@/lib/students/code";

describe("student codes", () => {
  it("counts A01..A99 then moves to the next letter", () => {
    expect(formatStudentCode(1)).toBe("A01");
    expect(formatStudentCode(99)).toBe("A99");
    expect(formatStudentCode(100)).toBe("B01");
    expect(formatStudentCode(2574)).toBe("Z99");
  });
  it("continues with two letters after Z99", () => {
    expect(formatStudentCode(2575)).toBe("AA01");
    expect(formatStudentCode(2674)).toBe("AB01");
  });
  it("never produces a 00 number and is unique over a long run", () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 10_000; n += 1) {
      const code = formatStudentCode(n);
      expect(code).toMatch(/^[A-Z]+(0[1-9]|[1-9]\d)$/);
      seen.add(code);
    }
    expect(seen.size).toBe(10_000);
  });
  it("normalises search input", () => {
    expect(parseStudentCodeQuery("a01")).toBe("A01");
    expect(parseStudentCodeQuery("B7")).toBe("B07");
    expect(parseStudentCodeQuery("aa-12")).toBe("AA12");
    expect(parseStudentCodeQuery("A00")).toBeNull();
    expect(parseStudentCodeQuery("Rahul")).toBeNull();
  });
});
