import { describe, expect, it } from "vitest";
import { acknowledge, discard, enqueue, readOutbox, reconcile, type StorageLike } from "@/lib/client/answerOutbox";

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe("answer outbox", () => {
  it("gives each save a seq above both the server's and the last queued one", () => {
    const s = memoryStorage();
    expect(enqueue(s, "a1", "q1", { x: 1 }, 5)).toBe(6);
    expect(enqueue(s, "a1", "q1", { x: 2 }, 5)).toBe(7);
    expect(readOutbox(s, "a1").q1).toEqual({ response: { x: 2 }, seq: 7 });
  });

  it("keeps a newer queued answer when an older save is acknowledged", () => {
    const s = memoryStorage();
    enqueue(s, "a1", "q1", { x: 1 }, 0); // seq 1 in flight…
    enqueue(s, "a1", "q1", { x: 2 }, 0); // …user changes answer: seq 2
    acknowledge(s, "a1", "q1", 1);
    expect(readOutbox(s, "a1").q1?.seq).toBe(2);
    acknowledge(s, "a1", "q1", 2);
    expect(readOutbox(s, "a1")).toEqual({});
    expect(s.data.size).toBe(0);
  });

  it("on reload keeps only answers the server never got", () => {
    const s = memoryStorage();
    enqueue(s, "a1", "q1", { x: 1 }, 3); // seq 4, never acked
    enqueue(s, "a1", "q2", { y: 1 }, 0); // seq 1, but the server already has seq 9
    enqueue(s, "a1", "gone", { z: 1 }, 0); // question no longer in the attempt
    const kept = reconcile(s, "a1", { q1: 3, q2: 9 });
    expect(Object.keys(kept)).toEqual(["q1"]);
    expect(readOutbox(s, "a1")).toEqual(kept);
  });

  it("isolates attempts and survives corrupt storage", () => {
    const s = memoryStorage();
    enqueue(s, "a1", "q1", { x: 1 }, 0);
    expect(readOutbox(s, "a2")).toEqual({});
    s.data.set("assessment-outbox:a3", "{not json");
    expect(readOutbox(s, "a3")).toEqual({});
  });

  it("discards a permanently rejected answer", () => {
    const s = memoryStorage();
    enqueue(s, "a1", "q1", { x: 1 }, 0);
    discard(s, "a1", "q1");
    expect(readOutbox(s, "a1")).toEqual({});
  });
});
