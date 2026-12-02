/**
 * Client-side answer outbox for the test player (§B8 "never lose an answer").
 * Every change is written here *before* it is sent; an entry is removed only
 * when the server acknowledges that exact seq. Entries survive reloads and
 * offline periods (localStorage), and are replayed on reconnect. The server
 * ignores a save whose seq isn't newer than the one it holds, so a late retry
 * can never overwrite a newer answer.
 *
 * Pure-ish: storage is injectable so the logic is unit-testable.
 */

export type OutboxEntry = { response: Record<string, unknown>; seq: number };
export type Outbox = Record<string, OutboxEntry>;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const key = (attemptId: string) => `assessment-outbox:${attemptId}`;

export function readOutbox(storage: StorageLike, attemptId: string): Outbox {
  try {
    const raw = storage.getItem(key(attemptId));
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    return parsed && typeof parsed === "object" ? (parsed as Outbox) : {};
  } catch {
    return {};
  }
}

function write(storage: StorageLike, attemptId: string, outbox: Outbox) {
  try {
    if (Object.keys(outbox).length === 0) storage.removeItem(key(attemptId));
    else storage.setItem(key(attemptId), JSON.stringify(outbox));
  } catch {
    /* storage full/blocked: the in-memory copy still retries this session */
  }
}

/** Queues a new answer; returns its seq (always greater than anything seen for this question). */
export function enqueue(storage: StorageLike, attemptId: string, questionKey: string, response: Record<string, unknown>, serverSeq: number): number {
  const outbox = readOutbox(storage, attemptId);
  const seq = Math.max(serverSeq, outbox[questionKey]?.seq ?? 0) + 1;
  outbox[questionKey] = { response, seq };
  write(storage, attemptId, outbox);
  return seq;
}

/** Drops an entry once the server has acknowledged that seq (or anything newer). */
export function acknowledge(storage: StorageLike, attemptId: string, questionKey: string, ackedSeq: number) {
  const outbox = readOutbox(storage, attemptId);
  if (outbox[questionKey] && outbox[questionKey].seq <= ackedSeq) {
    delete outbox[questionKey];
    write(storage, attemptId, outbox);
  }
}

export function discard(storage: StorageLike, attemptId: string, questionKey: string) {
  const outbox = readOutbox(storage, attemptId);
  delete outbox[questionKey];
  write(storage, attemptId, outbox);
}

/**
 * On load: keep only entries newer than what the server holds (those are
 * answers that never arrived) and drop the rest. Returns the survivors.
 */
export function reconcile(storage: StorageLike, attemptId: string, serverSeqs: Record<string, number>): Outbox {
  const outbox = readOutbox(storage, attemptId);
  const kept: Outbox = {};
  for (const [q, entry] of Object.entries(outbox)) {
    if (q in serverSeqs && entry.seq > (serverSeqs[q] ?? 0)) kept[q] = entry;
  }
  write(storage, attemptId, kept);
  return kept;
}

export function clearOutbox(storage: StorageLike, attemptId: string) {
  storage.removeItem(key(attemptId));
}
