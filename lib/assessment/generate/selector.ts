/**
 * Deterministic, explainable question selection (docs/class-3-12-assessment-ecosystem.md §B7).
 * Pure: same candidates + spec + seed ⇒ same paper, every time. The DB layer
 * (generate.ts) builds the candidate pool — already restricted to the
 * student's syllabus scope and to reviewer-approved versions — and this file
 * only decides *which* and *why*.
 *
 * Phase 3c inputs are coverage, difficulty mix, recency and exposure. Mastery
 * gaps / prerequisites / retention (Phase 4) plug in as extra slot targets and
 * reason codes without changing the shape of the output.
 */

export type Candidate = {
  questionId: string;
  versionId: string;
  topicId: string;
  objectiveIds: string[];
  difficultyLevel: number;
  type: string;
  variantGroupId: string | null;
  estimatedTimeSeconds: number;
  defaultMarks: number;
  /** How many tests already use it (spreads usage across the bank). */
  exposure: number;
  /** When this student last saw it (ms epoch), or null. */
  lastSeenAt: number | null;
  /** Previous-year board question (preferred by exam-readiness tests). */
  isPYQ?: boolean;
};

/** Per-topic override (Phase 4): aim at this level and explain the pick with this reason. */
export type TopicTarget = { level?: number; reasonCode: ReasonCode; reasonDetail: string };

export type ReasonCode =
  | "COVERAGE"
  | "UNTESTED_OBJECTIVE"
  | "REVISIT"
  | "FALLBACK_DIFFICULTY"
  | "FALLBACK_COVERAGE"
  | "PREREQUISITE"
  | "WEAK_TOPIC"
  | "RETENTION_CHECK"
  | "DIFFICULTY_UP"
  | "DIFFICULTY_DOWN"
  | "TEACHER_CHOSEN";

export type SelectionSpec = {
  count: number;
  /** Topics to cover, in syllabus order. Coverage is spread across them. */
  topicIds: string[];
  topicNames?: Record<string, string>;
  /** Relative weight per difficulty level 1–5 (need not sum to 1). */
  difficultyMix: Partial<Record<1 | 2 | 3 | 4 | 5, number>>;
  seed: string;
  nowMs: number;
  /** A question seen within this many days is avoided while alternatives exist. */
  recentDays?: number;
  /** Mastery-driven targets for some topics (remedial / revision / "just right" practice). */
  topicTargets?: Record<string, TopicTarget>;
  preferPYQ?: boolean;
};

export type Pick = {
  candidate: Candidate;
  targetLevel: number;
  reasonCode: ReasonCode;
  reasonDetail: string;
};

export type SelectionResult = { picks: Pick[]; shortfall: number };

// --- deterministic helpers ---------------------------------------------------

/** FNV-1a 32-bit — stable across runtimes, good enough for tie-breaking. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Largest-remainder apportionment of `total` across weights (ties broken by key order). */
export function apportion<K extends string | number>(total: number, weights: [K, number][]): Map<K, number> {
  const positive = weights.filter(([, w]) => w > 0);
  const out = new Map<K, number>(weights.map(([k]) => [k, 0]));
  const sum = positive.reduce((acc, [, w]) => acc + w, 0);
  if (total <= 0 || sum <= 0) return out;
  const raw = positive.map(([k, w]) => ({ k, exact: (w / sum) * total }));
  let assigned = 0;
  for (const r of raw) {
    const floor = Math.floor(r.exact);
    out.set(r.k, floor);
    assigned += floor;
  }
  const byRemainder = [...raw].sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)));
  for (let i = 0; assigned < total; i = (i + 1) % byRemainder.length) {
    out.set(byRemainder[i].k, (out.get(byRemainder[i].k) ?? 0) + 1);
    assigned += 1;
  }
  return out;
}

/** Target difficulty levels for `count` slots, ascending, following the mix. */
export function levelsForCount(count: number, mix: SelectionSpec["difficultyMix"]): number[] {
  const weights = ([1, 2, 3, 4, 5] as const).map((l) => [l, mix[l] ?? 0] as [number, number]);
  const alloc = apportion(count, weights);
  return [1, 2, 3, 4, 5].flatMap((l) => Array(alloc.get(l) ?? 0).fill(l) as number[]);
}

/** Per-topic slot counts: even spread, capped by what each topic can supply, overflow redistributed. */
export function allocateTopicSlots(count: number, topicIds: string[], available: Map<string, number>): Map<string, number> {
  const slots = new Map<string, number>(topicIds.map((t) => [t, 0]));
  let remaining = count;
  let open = topicIds.filter((t) => (available.get(t) ?? 0) > 0);
  while (remaining > 0 && open.length) {
    const share = apportion(remaining, open.map((t) => [t, 1] as [string, number]));
    let placed = 0;
    for (const t of open) {
      const room = (available.get(t) ?? 0) - (slots.get(t) ?? 0);
      const add = Math.min(share.get(t) ?? 0, room);
      slots.set(t, (slots.get(t) ?? 0) + add);
      placed += add;
    }
    remaining -= placed;
    open = open.filter((t) => (available.get(t) ?? 0) > (slots.get(t) ?? 0));
    if (placed === 0) break;
  }
  return slots;
}

/** Deterministic seeded shuffle (Fisher–Yates driven by hash32). */
export function seededOrder<T>(items: T[], seed: string): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = hash32(`${seed}:${i}`) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const DAY_MS = 86_400_000;

// --- selection ---------------------------------------------------------------------

export function selectQuestions(candidates: Candidate[], spec: SelectionSpec): SelectionResult {
  const recentMs = (spec.recentDays ?? 30) * DAY_MS;
  const inScope = new Set(spec.topicIds);
  const pool = candidates.filter((c) => inScope.has(c.topicId));

  const byTopic = new Map<string, Candidate[]>();
  for (const c of pool) {
    const list = byTopic.get(c.topicId) ?? [];
    list.push(c);
    byTopic.set(c.topicId, list);
  }
  // Supply per topic counts distinct variant groups, since only one of each can be picked.
  const supply = new Map<string, number>();
  for (const [topicId, list] of byTopic) {
    supply.set(topicId, new Set(list.map((c) => c.variantGroupId ?? c.questionId)).size);
  }

  const totalSupply = [...supply.values()].reduce((a, b) => a + b, 0);
  const count = Math.min(spec.count, totalSupply);
  const topicSlots = allocateTopicSlots(count, spec.topicIds, supply);

  // Slots in round-robin topic order (so consecutive questions vary in topic),
  // then the mix's levels dealt across them in a seeded order.
  const slotTopics: string[] = [];
  const left = new Map(topicSlots);
  while (slotTopics.length < count) {
    let progressed = false;
    for (const t of spec.topicIds) {
      if ((left.get(t) ?? 0) > 0) {
        slotTopics.push(t);
        left.set(t, (left.get(t) ?? 0) - 1);
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  const levels = seededOrder(levelsForCount(slotTopics.length, spec.difficultyMix), `${spec.seed}:levels`);

  const usedQuestions = new Set<string>();
  const usedGroups = new Set<string>();
  const coveredObjectives = new Set<string>();
  const picks: Pick[] = [];

  const name = (topicId: string) => spec.topicNames?.[topicId] ?? "this topic";

  const isRecent = (c: Candidate) => c.lastSeenAt !== null && spec.nowMs - c.lastSeenAt < recentMs;
  const available = (c: Candidate) => !usedQuestions.has(c.questionId) && !usedGroups.has(c.variantGroupId ?? c.questionId);

  function best(list: Candidate[], target: number, slotKey: string): Candidate | null {
    let chosen: Candidate | null = null;
    let chosenScore = Infinity;
    for (const c of list) {
      if (!available(c)) continue;
      const untested = c.objectiveIds.some((o) => !coveredObjectives.has(o));
      // Lower is better. Weights are ordered so each concern dominates the next:
      // recency (avoid repeats) > difficulty fit > new objectives > exposure > seeded tie-break.
      const score =
        (isRecent(c) ? 1000 : 0) +
        Math.abs(c.difficultyLevel - target) * 100 +
        (untested ? 0 : 10) +
        Math.min(c.exposure, 9) +
        (spec.preferPYQ && !c.isPYQ ? 5 : 0) +
        (hash32(`${spec.seed}:${slotKey}:${c.questionId}`) % 1000) / 1000;
      if (score < chosenScore) {
        chosenScore = score;
        chosen = c;
      }
    }
    return chosen;
  }

  slotTopics.forEach((topicId, i) => {
    const topicTarget = spec.topicTargets?.[topicId];
    const target = topicTarget?.level ?? levels[i] ?? 3;
    let chosen = best(byTopic.get(topicId) ?? [], target, `${i}`);
    let fallbackTopic = false;
    if (!chosen) {
      chosen = best(pool, target, `${i}:any`);
      fallbackTopic = Boolean(chosen);
    }
    if (!chosen) return;

    const untestedObjective = chosen.objectiveIds.find((o) => !coveredObjectives.has(o));
    let reasonCode: ReasonCode;
    let reasonDetail: string;
    if (isRecent(chosen)) {
      const days = Math.max(1, Math.round((spec.nowMs - (chosen.lastSeenAt ?? spec.nowMs)) / DAY_MS));
      reasonCode = "REVISIT";
      reasonDetail = `You saw this ${days} day${days === 1 ? "" : "s"} ago; there aren't enough new questions on ${name(chosen.topicId)} yet.`;
    } else if (fallbackTopic) {
      reasonCode = "FALLBACK_COVERAGE";
      reasonDetail = `Extra practice on ${name(chosen.topicId)} (not enough questions on ${name(topicId)} yet).`;
    } else if (chosen.difficultyLevel !== target) {
      reasonCode = "FALLBACK_DIFFICULTY";
      reasonDetail = `Covers ${name(topicId)} at level ${chosen.difficultyLevel} (no level-${target} question available).`;
    } else if (topicTarget) {
      reasonCode = topicTarget.reasonCode;
      reasonDetail = topicTarget.reasonDetail;
    } else if (untestedObjective) {
      reasonCode = "UNTESTED_OBJECTIVE";
      reasonDetail = `Checks a learning objective in ${name(topicId)} this test hadn't covered yet.`;
    } else {
      reasonCode = "COVERAGE";
      reasonDetail = `Covers ${name(topicId)} at level ${target}.`;
    }

    usedQuestions.add(chosen.questionId);
    usedGroups.add(chosen.variantGroupId ?? chosen.questionId);
    for (const o of chosen.objectiveIds) coveredObjectives.add(o);
    picks.push({ candidate: chosen, targetLevel: target, reasonCode, reasonDetail });
  });

  return { picks, shortfall: Math.max(0, spec.count - picks.length) };
}

/** Presentation order: gentle ramp (easiest first), topics interleaved within a level, stable. */
export function orderForPresentation(picks: Pick[], topicOrder: string[]): Pick[] {
  const topicIndex = new Map(topicOrder.map((t, i) => [t, i]));
  return [...picks].sort(
    (a, b) =>
      a.candidate.difficultyLevel - b.candidate.difficultyLevel ||
      (topicIndex.get(a.candidate.topicId) ?? 0) - (topicIndex.get(b.candidate.topicId) ?? 0) ||
      a.candidate.questionId.localeCompare(b.candidate.questionId),
  );
}
