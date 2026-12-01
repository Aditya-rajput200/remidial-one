import { describe, expect, it } from "vitest";
import { stageForClass, presetForClass, isClassLevel } from "@/lib/curriculum/stage";
import { wouldCreatePrerequisiteCycle, nestTopics, nextSequentialCode, reorderBySwap } from "@/lib/curriculum/graph";
import { canApplyOp, canPublish } from "@/lib/curriculum/policy";
import { matchSubjectsToSyllabi, scopeTopicWhere } from "@/lib/curriculum/scope";
import { academicProfileSchema } from "@/lib/validation/curriculum";

describe("stage", () => {
  it("maps classes to stages", () => {
    expect(stageForClass(3)).toBe("FOUNDATION");
    expect(stageForClass(5)).toBe("FOUNDATION");
    expect(stageForClass(6)).toBe("CONCEPTUAL");
    expect(stageForClass(8)).toBe("CONCEPTUAL");
    expect(stageForClass(9)).toBe("EXCELLENCE");
    expect(stageForClass(12)).toBe("EXCELLENCE");
  });
  it("rejects out-of-range classes", () => {
    expect(() => stageForClass(2)).toThrow(RangeError);
    expect(() => stageForClass(13)).toThrow(RangeError);
    expect(isClassLevel(7.5)).toBe(false);
  });
  it("never allows negative marking for foundation", () => {
    expect(presetForClass(4).negativeMarkingAllowed).toBe(false);
    expect(presetForClass(4).leaderboardsAllowed).toBe(false);
  });
});

describe("prerequisite cycles", () => {
  const graph: Record<string, string[]> = { B: ["C"], C: ["D"] };
  const fetch = async (ids: string[]) =>
    ids.flatMap((id) => (graph[id] ?? []).map((p) => ({ topicId: id, prerequisiteTopicId: p })));

  it("detects self edges", async () => expect(await wouldCreatePrerequisiteCycle("A", "A", fetch)).toBe(true));
  it("detects transitive cycles", async () => expect(await wouldCreatePrerequisiteCycle("D", "B", fetch)).toBe(true));
  it("allows acyclic edges", async () => expect(await wouldCreatePrerequisiteCycle("A", "B", fetch)).toBe(false));
});

describe("tree helpers", () => {
  it("nests subtopics in order", () => {
    const tree = nestTopics([
      { id: "s2", parentTopicId: "t1", order: 1, name: "b" },
      { id: "t1", parentTopicId: null, order: 0, name: "T" },
      { id: "s1", parentTopicId: "t1", order: 0, name: "a" },
    ]);
    expect(tree).toHaveLength(1);
    expect(tree[0].subtopics.map((s) => s.id)).toEqual(["s1", "s2"]);
  });
  it("generates next codes", () => {
    expect(nextSequentialCode("LO", [])).toBe("LO1");
    expect(nextSequentialCode("LO", ["LO1", "LO7", "X3"])).toBe("LO8");
  });
  it("swaps neighbours and no-ops at edges", () => {
    const items = [{ id: "a", order: 0 }, { id: "b", order: 0 }, { id: "c", order: 5 }];
    expect(reorderBySwap(items, "a", "up")).toEqual([]);
    const moved = reorderBySwap(items, "c", "up");
    expect(moved.map((m) => m.id)).toEqual(["a", "c", "b"]);
  });
});

describe("policy", () => {
  it("blocks deletes on ACTIVE and everything on ARCHIVED", () => {
    expect(canApplyOp("DRAFT", "deleteTopic").ok).toBe(true);
    expect(canApplyOp("ACTIVE", "deleteTopic").ok).toBe(false);
    expect(canApplyOp("ACTIVE", "addTopic").ok).toBe(true);
    expect(canApplyOp("ACTIVE", "removePrerequisite").ok).toBe(true);
    expect(canApplyOp("ARCHIVED", "addTopic").ok).toBe(false);
  });
  it("requires content before publishing", () => {
    expect(canPublish({ status: "DRAFT", chapterCount: 0, topicCount: 0 }).ok).toBe(false);
    expect(canPublish({ status: "DRAFT", chapterCount: 1, topicCount: 0 }).ok).toBe(false);
    expect(canPublish({ status: "DRAFT", chapterCount: 1, topicCount: 1 }).ok).toBe(true);
    expect(canPublish({ status: "ACTIVE", chapterCount: 1, topicCount: 1 }).ok).toBe(false);
  });
});

describe("scope", () => {
  it("pairs subjects with their newest active syllabus, null when none", () => {
    const result = matchSubjectsToSyllabi(
      [{ id: "m", name: "Maths" }, { id: "e", name: "English" }],
      [{ id: "s1", subjectId: "m", version: 1 }, { id: "s2", subjectId: "m", version: 2 }],
    );
    expect(result).toEqual([
      { subjectId: "e", subjectName: "English", syllabusId: null, syllabusVersion: null },
      { subjectId: "m", subjectName: "Maths", syllabusId: "s2", syllabusVersion: 2 },
    ]);
  });
  it("fails closed on an empty scope", () => {
    expect(scopeTopicWhere({ syllabusIds: [] })).toEqual({ chapter: { syllabusId: { in: [] } } });
  });
});

describe("academic profile validation", () => {
  const base = { boardId: "b", academicYearId: "y", subjectIds: ["m", "m"] };
  it("drops stream and exam tracks where they don't apply and dedupes subjects", () => {
    const v = academicProfileSchema.parse({ ...base, classLevel: 7, stream: "PCM", examTracks: ["JEE"] });
    expect(v.stream).toBeNull();
    expect(v.examTracks).toEqual([]);
    expect(v.subjectIds).toEqual(["m"]);
  });
  it("keeps stream for class 11", () => {
    expect(academicProfileSchema.parse({ ...base, classLevel: 11, stream: "PCB" }).stream).toBe("PCB");
  });
  it("rejects class 2", () => {
    expect(() => academicProfileSchema.parse({ ...base, classLevel: 2 })).toThrow();
  });
});
