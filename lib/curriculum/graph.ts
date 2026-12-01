/**
 * Pure graph helpers for the curriculum tree and the prerequisite graph.
 * DB-free so they're unit-tested directly; lib/curriculum/syllabus.ts feeds
 * them rows.
 */

/**
 * Would adding the edge "topicId requires prerequisiteTopicId" create a cycle?
 * True when prerequisiteTopicId already (transitively) requires topicId.
 *
 * `fetchPrerequisites` returns, for a batch of topic ids, the topics each of
 * them requires — so the DB layer can walk the graph breadth-first with one
 * query per level instead of loading every edge.
 */
export async function wouldCreatePrerequisiteCycle(
  topicId: string,
  prerequisiteTopicId: string,
  fetchPrerequisites: (topicIds: string[]) => Promise<{ topicId: string; prerequisiteTopicId: string }[]>,
  maxDepth = 50,
): Promise<boolean> {
  if (topicId === prerequisiteTopicId) return true;

  const seen = new Set<string>([prerequisiteTopicId]);
  let frontier = [prerequisiteTopicId];

  for (let depth = 0; depth < maxDepth && frontier.length > 0; depth += 1) {
    const edges = await fetchPrerequisites(frontier);
    const next: string[] = [];
    for (const edge of edges) {
      if (edge.prerequisiteTopicId === topicId) return true;
      if (!seen.has(edge.prerequisiteTopicId)) {
        seen.add(edge.prerequisiteTopicId);
        next.push(edge.prerequisiteTopicId);
      }
    }
    frontier = next;
  }
  // Depth exhausted: refuse rather than risk an undetected cycle.
  return frontier.length > 0;
}

/** Nests flat topics (one level of subtopics) under their parents, both levels ordered. */
export function nestTopics<T extends { id: string; parentTopicId: string | null; order: number; name: string }>(
  topics: T[],
): (T & { subtopics: T[] })[] {
  const byOrder = (a: T, b: T) => a.order - b.order || a.name.localeCompare(b.name);
  const ids = new Set(topics.map((t) => t.id));
  const children = new Map<string, T[]>();
  const roots: T[] = [];

  for (const topic of topics) {
    // A subtopic whose parent isn't in this set (shouldn't happen) is shown at the top level rather than lost.
    if (topic.parentTopicId && ids.has(topic.parentTopicId)) {
      const list = children.get(topic.parentTopicId) ?? [];
      list.push(topic);
      children.set(topic.parentTopicId, list);
    } else {
      roots.push(topic);
    }
  }

  return roots.sort(byOrder).map((root) => ({ ...root, subtopics: (children.get(root.id) ?? []).sort(byOrder) }));
}

/** Next free code like LO1, LO2… for objectives / M1, M2… for misconceptions. */
export function nextSequentialCode(prefix: string, existingCodes: string[]): string {
  const pattern = new RegExp(`^${prefix}(\\d+)$`, "i");
  const max = existingCodes.reduce((acc, code) => {
    const match = code.match(pattern);
    return match ? Math.max(acc, Number(match[1])) : acc;
  }, 0);
  return `${prefix}${max + 1}`;
}

/** Swaps an item with its neighbour; returns the new [id, order] pairs to persist, or [] at an edge. */
export function reorderBySwap(
  items: { id: string; order: number }[],
  id: string,
  direction: "up" | "down",
): { id: string; order: number }[] {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const index = sorted.findIndex((item) => item.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= sorted.length) return [];
  [sorted[index], sorted[target]] = [sorted[target], sorted[index]];
  // Renumber densely so legacy duplicate `order` values don't make swaps no-ops.
  return sorted.map((item, position) => ({ id: item.id, order: position }));
}
