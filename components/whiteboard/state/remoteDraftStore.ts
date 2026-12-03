import { create } from "zustand";

export type DraftKind = "path" | "rect" | "line" | "text";
export type DraftStyle = { stroke: string; strokeWidth: number; opacity: number };

export type RemoteDraft = {
  userId: string;
  pageId: string;
  kind: DraftKind;
  /** path: absolute world points accumulated so far; rect/line: [x1, y1, x2, y2]; text: [x, y]. */
  points: number[];
  style: DraftStyle;
  /** text drafts only: the full text typed so far, and its size. */
  text?: string;
  fontSize?: number;
  /** Pen lifted — kept on screen until the persisted OBJECT_CREATE (same id) lands. */
  ended: boolean;
  touchedAt: number;
};

/** A finished preview is held this long at most while waiting for its saved object. */
export const ENDED_DRAFT_TTL_MS = 60_000;
/** A preview that stops updating mid-stroke (sender dropped) is cleared after this. */
export const STALE_DRAFT_TTL_MS = 10_000;

const DEFAULT_STYLE: DraftStyle = { stroke: "#111827", strokeWidth: 3, opacity: 1 };

type RemoteDraftState = {
  drafts: Record<string, RemoteDraft>;
  apply: (msg: {
    userId: string;
    pageId: string;
    draftId: string;
    kind: DraftKind;
    points: number[];
    style?: DraftStyle;
    text?: string;
    fontSize?: number;
  }) => void;
  end: (draftId: string, discard: boolean) => void;
  /** The saved object arrived — its preview is no longer needed. */
  remove: (draftId: string) => void;
  prune: (now: number) => void;
  clear: () => void;
};

/**
 * Other participants' in-progress strokes/shapes, streamed over the
 * whiteboard socket as ephemeral "draft" messages (never persisted). This is
 * what makes writing appear live for everyone instead of only after pen-up +
 * the server's database write. Keyed by draftId === the id the finished
 * object will have.
 */
export const useRemoteDraftStore = create<RemoteDraftState>((set) => ({
  drafts: {},

  apply: (msg) =>
    set((state) => {
      const existing = state.drafts[msg.draftId];
      const points =
        msg.kind === "path" ? [...(existing?.points ?? []), ...msg.points] : msg.points;
      return {
        drafts: {
          ...state.drafts,
          [msg.draftId]: {
            userId: msg.userId,
            pageId: msg.pageId,
            kind: msg.kind,
            points,
            style: msg.style ?? existing?.style ?? DEFAULT_STYLE,
            text: msg.text ?? existing?.text,
            fontSize: msg.fontSize ?? existing?.fontSize,
            ended: false,
            touchedAt: Date.now(),
          },
        },
      };
    }),

  end: (draftId, discard) =>
    set((state) => {
      const existing = state.drafts[draftId];
      if (!existing) return state;
      const drafts = { ...state.drafts };
      if (discard) delete drafts[draftId];
      else drafts[draftId] = { ...existing, ended: true, touchedAt: Date.now() };
      return { drafts };
    }),

  remove: (draftId) =>
    set((state) => {
      if (!state.drafts[draftId]) return state;
      const drafts = { ...state.drafts };
      delete drafts[draftId];
      return { drafts };
    }),

  prune: (now) =>
    set((state) => {
      let changed = false;
      const drafts: Record<string, RemoteDraft> = {};
      for (const [id, d] of Object.entries(state.drafts)) {
        const ttl = d.ended ? ENDED_DRAFT_TTL_MS : STALE_DRAFT_TTL_MS;
        if (now - d.touchedAt < ttl) drafts[id] = d;
        else changed = true;
      }
      return changed ? { drafts } : state;
    }),

  clear: () => set({ drafts: {} }),
}));
