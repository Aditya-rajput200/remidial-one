"use client";

import { flushSync } from "react-dom";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Arrow, Circle, Layer, Line, Rect, Stage } from "react-konva";
import Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import { useWhiteboardStore } from "../state/whiteboardStore";
import { useLaserStore } from "../state/laserStore";
import { inputKindOf, shouldRejectInput, type InputKind } from "../state/palmRejection";
import type { WhiteboardObjectRecord } from "../state/undoRedoStack";
import { nextZIndex } from "../state/nextZIndex";
import { ObjectLayer } from "./ObjectLayer";
import { SelectionOverlay } from "./SelectionOverlay";
import { EditHandles } from "./EditHandles";
import { LaserLayer } from "./LaserLayer";
import { RemoteDraftLayer } from "./RemoteDraftLayer";
import type { DraftKind, DraftStyle } from "../state/remoteDraftStore";
import { HANDWRITING_FONT, TEXT_LINE_HEIGHT } from "../fonts";
import { getObjectBounds } from "./bounds";
import { arrowHeadSize } from "./arrowHead";
import { beautifyStroke } from "./smartInk";
import { eraserHits } from "./eraser";
import { useSmartInkStore } from "../state/smartInkStore";
import { BOARD_BG, inkFor, useBoardThemeStore } from "../state/boardTheme";
import type { ObjectCreatePayload, WhiteboardOperationType } from "@/lib/whiteboard/protocol";

type Props = {
  pageId: string | null;
  canEdit: boolean;
  sendOp: (opType: WhiteboardOperationType, pageId: string | null, payload: unknown) => void;
  /** Only needed for the laser-pointer tool — every other tool goes through sendOp. */
  userId?: string | null;
  sendLaser?: (pageId: string, x: number, y: number) => void;
  /** True while this client has "Present" toggled on — see the viewport
   * broadcast effect below. */
  isPresenting?: boolean;
  sendViewport?: (pageId: string, x: number, y: number, scale: number, presenting: boolean) => void;
  /** Streams the in-progress stroke/shape so everyone sees it as it's drawn (ephemeral). */
  sendDraft?: (
    pageId: string,
    draftId: string,
    kind: DraftKind,
    points: number[],
    style?: DraftStyle,
    textInfo?: { text: string; fontSize: number },
  ) => void;
  sendDraftEnd?: (draftId: string, discard: boolean) => void;
};

export type BoardStageHandle = {
  /** Renders the current board to a PNG data URL, or null if the stage isn't mounted yet. */
  getSnapshot: () => string | null;
};

// `id` is chosen at pointer-down and becomes the saved object's id, so the
// live preview others see (streamed as "draft" messages) is replaced by
// exactly that object when its OBJECT_CREATE lands.
type DraftShape =
  | { kind: "path"; id: string; points: number[] } // absolute world coords while drawing
  | { kind: "rect" | "line" | "arrow"; id: string; start: { x: number; y: number }; current: { x: number; y: number } }
  | { kind: "marquee"; start: { x: number; y: number }; current: { x: number; y: number } }
  | null;

/** The inline handwritten-text editor (Text tool). `id` is the new object's id, or the TEXT object being edited. */
type TextEditing = {
  id: string;
  isNew: boolean;
  x: number;
  y: number;
  text: string;
  originalText: string;
  fontSize: number;
  color: string;
};

const MARQUEE_DRAG_THRESHOLD = 4; // px in world space — below this, treat as a click, not a drag

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const ZOOM_STEP = 1.05;

/** Eraser circle radius in screen px (divided by zoom, so it feels the same at any zoom). */
const ERASER_RADIUS_PX = 12;

const LASER_SAMPLE_INTERVAL_MS = 35; // ~28 samples/sec on the wire — smooth trail without flooding the socket
const VIEWPORT_SAMPLE_INTERVAL_MS = 80; // ~12/sec — panning/zoom doesn't need laser-trail smoothness
const DRAFT_SAMPLE_INTERVAL_MS = 40; // ~25/sec live stroke streaming to everyone else
const MAX_DRAFT_CHUNK = 4000; // numbers per message — matches the server's bound

export const BoardStage = forwardRef<BoardStageHandle, Props>(function BoardStage(
  { pageId, canEdit, sendOp, userId, sendLaser, isPresenting = false, sendViewport, sendDraft, sendDraftEnd },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const drawingRef = useRef(false);
  const lastLaserSampleRef = useRef(0);
  const lastViewportSampleRef = useRef(0);
  const wasPresentingRef = useRef(false);
  const lastDraftSampleRef = useRef(0);
  // How many path numbers have already been streamed for the current stroke.
  const draftSentCountRef = useRef(0);
  // Mirrors `draft` so handlePointerUp can read the latest value synchronously
  // and run its side effects (setSelectedIds, commitDraft, ...) as plain
  // event-handler code — NOT inside a setDraft updater, where React forbids
  // triggering other components' state updates ("Cannot update a component
  // while rendering a different component").
  const draftRef = useRef<DraftShape>(null);
  // The one pointer that owns the current gesture — every other pointer
  // (a resting palm, a second finger) is ignored until it lifts.
  const activePointerRef = useRef<{ id: number; kind: InputKind } | null>(null);
  // One eraser swipe: everything it removed (booked as ONE undo step on
  // release), where it started (a tap may erase an image), where it was last.
  const eraseRef = useRef<{ start: { x: number; y: number }; last: { x: number; y: number }; erased: WhiteboardObjectRecord[]; moved: boolean } | null>(null);
  const eraserCursorRef = useRef<Konva.Circle | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [stageTransform, setStageTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [draft, setDraft] = useState<DraftShape>(null);
  // Ref is the source of truth (commit can be triggered from blur, a new
  // click, or a tool switch — whichever comes first wins, exactly once).
  const textEditRef = useRef<TextEditing | null>(null);
  const [textEdit, setTextEdit] = useState<TextEditing | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  const tool = useWhiteboardStore((s) => s.tool);
  const strokeColor = useWhiteboardStore((s) => s.strokeColor);
  const strokeWidth = useWhiteboardStore((s) => s.strokeWidth);
  const createObjectLocal = useWhiteboardStore((s) => s.createObjectLocal);
  const setSelected = useWhiteboardStore((s) => s.setSelected);
  const setSelectedIds = useWhiteboardStore((s) => s.setSelectedIds);
  const clearSelection = useWhiteboardStore((s) => s.clearSelection);
  const fontSize = useWhiteboardStore((s) => s.fontSize);
  const updateObjectLocal = useWhiteboardStore((s) => s.updateObjectLocal);
  const deleteObjectLocal = useWhiteboardStore((s) => s.deleteObjectLocal);
  const presenterViewport = useWhiteboardStore((s) => s.presenterViewport);
  const isFollowingPresenter = useWhiteboardStore((s) => s.isFollowingPresenter);
  const dark = useBoardThemeStore((s) => s.dark);

  // Auto-rotate: when the board's box changes size — a tablet turned between
  // portrait and landscape, a window resize, the mobile URL bar showing —
  // keep the point that was in the middle of the screen in the middle. On a
  // real orientation flip also zoom so the same WIDTH of board stays visible,
  // so writing that filled the screen isn't cut off at the sides.
  const prevSizeRef = useRef({ width: 0, height: 0 });
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      const prev = prevSizeRef.current;
      prevSizeRef.current = { width, height };
      setSize({ width, height });
      // Hidden (display:none → 0×0) or first measurement: nothing to keep.
      if (!prev.width || !prev.height || !width || !height) return;
      if (prev.width === width && prev.height === height) return;
      const rotated = prev.width > prev.height !== width > height;
      setStageTransform((t) => {
        const centreX = (prev.width / 2 - t.x) / t.scale;
        const centreY = (prev.height / 2 - t.y) / t.scale;
        const scale = rotated ? clamp(t.scale * (width / prev.width), MIN_ZOOM, MAX_ZOOM) : t.scale;
        return { scale, x: width / 2 - centreX * scale, y: height / 2 - centreY * scale };
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Broadcasts this client's own pan/zoom while presenting (throttled, same
  // idea as the laser sampler), and fires one explicit stop the moment
  // presenting turns off — a silent stop would leave followers frozen on
  // the last frame with no signal that presenting ended.
  useEffect(() => {
    if (!isPresenting || !pageId) {
      if (wasPresentingRef.current && pageId) sendViewport?.(pageId, stageTransform.x, stageTransform.y, stageTransform.scale, false);
      wasPresentingRef.current = false;
      return;
    }
    const justStarted = !wasPresentingRef.current;
    const now = performance.now();
    if (!justStarted && now - lastViewportSampleRef.current < VIEWPORT_SAMPLE_INTERVAL_MS) return;
    lastViewportSampleRef.current = now;
    wasPresentingRef.current = true;
    sendViewport?.(pageId, stageTransform.x, stageTransform.y, stageTransform.scale, true);
  }, [isPresenting, pageId, stageTransform, sendViewport]);

  const isLockedToPresenter = !isPresenting && isFollowingPresenter && Boolean(presenterViewport);
  // Derived, not synced into stageTransform via an effect: while following,
  // the presenter's broadcast IS the transform for render purposes, but the
  // underlying local `stageTransform` stays untouched — the moment the
  // viewer stops following, their own pan/zoom simply resumes from wherever
  // it was, with no extra state-copying step in between.
  const displayTransform = isLockedToPresenter && presenterViewport ? presenterViewport : stageTransform;

  const getWorldPointer = useCallback((): { x: number; y: number } | null => {
    const pos = stageRef.current?.getRelativePointerPosition();
    return pos ? { x: pos.x, y: pos.y } : null;
  }, []);

  // ---------------------------------------------------------------------
  // Text tool: inline editor + live typing preview for everyone else.
  // ---------------------------------------------------------------------
  const streamText = useCallback(
    (edit: TextEditing) => {
      if (!pageId || !sendDraft) return;
      sendDraft(pageId, edit.id, "text", [edit.x, edit.y], { stroke: edit.color, strokeWidth: 1, opacity: 1 }, {
        text: edit.text,
        fontSize: edit.fontSize,
      });
    },
    [pageId, sendDraft],
  );

  const commitText = useCallback(() => {
    const edit = textEditRef.current;
    if (!edit) return;
    textEditRef.current = null;
    setTextEdit(null);
    const text = edit.text.replace(/\s+$/, "");
    const size = measureText(text, edit.fontSize);
    const data = { text, fontSize: edit.fontSize, fill: edit.color };

    if (edit.isNew) {
      if (!text || !pageId) {
        sendDraftEnd?.(edit.id, true);
        return;
      }
      const object: WhiteboardObjectRecord = {
        id: edit.id,
        type: "TEXT",
        x: edit.x,
        y: edit.y,
        width: size.width,
        height: size.height,
        rotation: 0,
        zIndex: nextZIndex(),
        data,
        createdById: "",
      };
      createObjectLocal(object);
      sendOp("OBJECT_CREATE", pageId, toCreatePayload(object));
      sendDraftEnd?.(edit.id, false);
      return;
    }

    const existing = useWhiteboardStore.getState().objects[edit.id];
    if (!existing) {
      sendDraftEnd?.(edit.id, true);
      return;
    }
    if (!text) {
      // Emptied out — remove the text (others' preview clears when the delete lands).
      deleteObjectLocal(edit.id);
      sendOp("OBJECT_DELETE", pageId, { id: edit.id });
      sendDraftEnd?.(edit.id, false);
      return;
    }
    if (text === edit.originalText) {
      sendDraftEnd?.(edit.id, true); // nothing changed — drop others' preview right away
      return;
    }
    const changes = { data: { ...existing.data, ...data }, width: size.width, height: size.height };
    updateObjectLocal(edit.id, changes);
    sendOp("OBJECT_UPDATE", pageId, { id: edit.id, type: "TEXT", changes });
    sendDraftEnd?.(edit.id, false);
  }, [pageId, createObjectLocal, sendOp, sendDraftEnd, updateObjectLocal, deleteObjectLocal]);

  const beginText = useCallback(
    (edit: TextEditing) => {
      commitText(); // finish any box that's already open first
      textEditRef.current = edit;
      setTextEdit(edit);
      clearSelection();
      if (!edit.isNew) streamText(edit); // hide the original for others while it's being edited
    },
    [commitText, clearSelection, streamText],
  );

  /** Edit an existing TEXT object (text-tool click or double-click — see ObjectLayer). */
  const editTextObject = useCallback(
    (id: string) => {
      const object = useWhiteboardStore.getState().objects[id];
      if (!object || object.type !== "TEXT") return;
      const text = (object.data.text as string) ?? "";
      beginText({
        id,
        isNew: false,
        x: object.x,
        y: object.y,
        text,
        originalText: text,
        fontSize: (object.data.fontSize as number) ?? 28,
        color: (object.data.fill as string) ?? "#111111",
      });
    },
    [beginText],
  );

  // Select tool: Enter on a lone selected text box opens it for editing
  // (same as double-clicking it).
  useEffect(() => {
    if (!canEdit || tool !== "select") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Enter" || textEditRef.current) return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
      const { selectedIds, objects } = useWhiteboardStore.getState();
      if (selectedIds.length !== 1 || objects[selectedIds[0]]?.type !== "TEXT") return;
      event.preventDefault();
      editTextObject(selectedIds[0]);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canEdit, tool, editTextObject]);

  useEffect(() => {
    if (tool !== "eraser") moveEraserCursor(null);
  }, [tool]);

  // Leaving the text/select tools or switching page closes the editor.
  useEffect(() => {
    if (tool !== "text" && tool !== "select") commitText();
  }, [tool, commitText]);
  useEffect(() => () => commitText(), [pageId, commitText]);

  // Auto-size the textarea to its content (no wrapping, like Excalidraw).
  useLayoutEffect(() => {
    const el = textAreaRef.current;
    if (!el || !textEdit) return;
    el.style.height = "0px";
    el.style.width = "0px";
    el.style.height = `${el.scrollHeight}px`;
    el.style.width = `${Math.max(el.scrollWidth + 4, textEdit.fontSize * stageTransform.scale)}px`;
  });

  /** Throws away the in-progress gesture without committing anything (palm/multi-touch). */
  const abortGesture = useCallback(() => {
    // An interrupted eraser swipe already deleted things (and told everyone) —
    // still book them as one undo step rather than dropping them.
    const erase = eraseRef.current;
    eraseRef.current = null;
    if (erase?.erased.length) useWhiteboardStore.getState().recordDeletes(erase.erased);
    const current = draftRef.current;
    drawingRef.current = false;
    activePointerRef.current = null;
    draftRef.current = null;
    setDraft(null);
    if (current && current.kind !== "marquee") sendDraftEnd?.(current.id, true);
  }, [sendDraftEnd]);

  const handlePointerDown = useCallback(
    (e: KonvaEventObject<PointerEvent>) => {
      if (!canEdit || !pageId) return;

      // --- Palm rejection -------------------------------------------------
      const evt = e.evt;
      if (shouldRejectInput(evt, tool)) return;
      const kind = inputKindOf(evt);
      const active = activePointerRef.current;
      if (active && active.id !== evt.pointerId) {
        if (kind === "pen" && active.kind !== "pen") {
          // The palm/finger landed first and has been "drawing" — the pen
          // is the real input, so drop that stroke and let the pen start.
          abortGesture();
        } else {
          // A second finger mid-stroke means a palm or a pinch, not writing.
          if (kind === "touch" && active.kind === "touch") abortGesture();
          return;
        }
      }

      if (tool === "text") {
        const point = getWorldPointer();
        if (!point) return;
        e.evt.preventDefault(); // keep focus in the new text box instead of the canvas
        beginText({
          id: crypto.randomUUID(),
          isNew: true,
          x: point.x,
          // Caret's first line is centred on the click, like Excalidraw.
          y: point.y - (fontSize * TEXT_LINE_HEIGHT) / 2,
          text: "",
          originalText: "",
          fontSize,
          color: strokeColor,
        });
        return;
      }

      if (tool === "select") {
        // Only start a marquee when the click lands on empty canvas — a
        // click on a shape is handled by that shape's own onMouseDown in
        // ObjectLayer (Konva still bubbles it up here too, so e.target is
        // how the two cases are told apart).
        const stage = stageRef.current;
        if (!stage || e.target !== stage) return;
        const point = getWorldPointer();
        if (!point) return;
        drawingRef.current = true;
        claimPointer(evt, kind);
        draftRef.current = { kind: "marquee", start: point, current: point };
        setDraft(draftRef.current);
        return;
      }

      if (tool === "pan") return;

      if (tool === "eraser") {
        const point = getWorldPointer();
        if (!point) return;
        drawingRef.current = true;
        claimPointer(evt, kind);
        eraseRef.current = { start: point, last: point, erased: [], moved: false };
        eraseAlong(point, point, false);
        return;
      }

      // Laser has no draft/commit step (nothing is ever persisted), but it
      // still only draws click-and-drag, same press-driven gesture as pen —
      // handlePointerMove gates on drawingRef just like the other tools.
      if (tool === "laser") {
        drawingRef.current = true;
        claimPointer(evt, kind);
        return;
      }

      const point = getWorldPointer();
      if (!point) return;
      drawingRef.current = true;
      claimPointer(evt, kind);

      const id = crypto.randomUUID();
      draftSentCountRef.current = 0;
      lastDraftSampleRef.current = 0;
      if (tool === "pen" || tool === "highlighter") {
        draftRef.current = { kind: "path", id, points: [point.x, point.y] };
      } else if (tool === "rectangle") {
        draftRef.current = { kind: "rect", id, start: point, current: point };
      } else if (tool === "line") {
        draftRef.current = { kind: "line", id, start: point, current: point };
      } else if (tool === "arrow") {
        draftRef.current = { kind: "arrow", id, start: point, current: point };
      }
      setDraft(draftRef.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- eraseAlong reads canEdit/pageId/sendOp (listed) + refs
    [canEdit, pageId, tool, getWorldPointer, beginText, fontSize, strokeColor, abortGesture, sendOp],
  );

  /**
   * Removes every object the eraser circle touches while moving a→b, tells
   * everyone (OBJECT_DELETE), and returns what was removed. `topOnly` erases
   * just the top-most hit (used for a tap on an image).
   */
  function eraseAt(a: { x: number; y: number }, b: { x: number; y: number }, images: boolean, topOnly = false): WhiteboardObjectRecord[] {
    if (!canEdit || !pageId) return [];
    const store = useWhiteboardStore.getState();
    const radius = ERASER_RADIUS_PX / (stageRef.current?.scaleX() ?? 1);
    let hits = Object.values(store.objects).filter((object) => eraserHits(object, a, b, radius, { images }));
    if (!hits.length) return [];
    if (topOnly) hits = [hits.reduce((top, o) => (o.zIndex > top.zIndex ? o : top))];
    for (const object of hits) {
      store.removeObjectLocal(object.id);
      sendOp("OBJECT_DELETE", pageId, { id: object.id });
    }
    return hits;
  }

  function eraseAlong(a: { x: number; y: number }, b: { x: number; y: number }, images: boolean) {
    const removed = eraseAt(a, b, images);
    if (removed.length) eraseRef.current?.erased.push(...removed);
  }

  /** The eraser circle follows the pointer (drawn on its own tiny layer — no content redraw). */
  function moveEraserCursor(point: { x: number; y: number } | null) {
    const circle = eraserCursorRef.current;
    if (!circle) return;
    if (!point) {
      circle.visible(false);
    } else {
      const scale = stageRef.current?.scaleX() ?? 1;
      circle.position(point);
      circle.radius(ERASER_RADIUS_PX / scale);
      circle.strokeWidth(1.5 / scale);
      circle.visible(true);
    }
    circle.getLayer()?.batchDraw();
  }

  /** Locks the gesture to this pointer and keeps its events coming even if it strays off the canvas. */
  function claimPointer(evt: PointerEvent, kind: InputKind) {
    activePointerRef.current = { id: evt.pointerId, kind };
    try {
      (evt.target as Element | null)?.setPointerCapture?.(evt.pointerId);
    } catch {
      // pointer already gone — harmless
    }
  }

  /** Ignore moves/ups from anything but the pointer that owns the gesture. */
  function isForeignPointer(evt: PointerEvent): boolean {
    const active = activePointerRef.current;
    return active !== null && active.id !== evt.pointerId;
  }

  const handlePointerMove = useCallback((e: KonvaEventObject<PointerEvent>) => {
    if (isForeignPointer(e.evt)) return;
    if (tool === "eraser") {
      const point = getWorldPointer();
      if (!point) return;
      moveEraserCursor(point);
      const erase = eraseRef.current;
      if (!drawingRef.current || !erase) return;
      eraseAlong(erase.last, point, false);
      const scale = stageRef.current?.scaleX() ?? 1;
      if (Math.hypot(point.x - erase.start.x, point.y - erase.start.y) * scale > 4) erase.moved = true;
      erase.last = point;
      return;
    }
    if (tool === "laser") {
      // Click-and-drag only, same gesture as pen — never touches
      // sendOp/createObjectLocal though: no undo entry, nothing persisted,
      // matches the dedicated "laser" wire message (see
      // lib/whiteboard/protocol.ts) rather than "op".
      if (!drawingRef.current || !pageId || !userId) return;
      const now = performance.now();
      if (now - lastLaserSampleRef.current < LASER_SAMPLE_INTERVAL_MS) return;
      lastLaserSampleRef.current = now;
      const point = getWorldPointer();
      if (!point) return;
      useLaserStore.getState().addPoint(userId, point.x, point.y);
      sendLaser?.(pageId, point.x, point.y);
      return;
    }

    if (!drawingRef.current) return;
    const point = getWorldPointer();
    if (!point) return;
    const current = draftRef.current;
    if (!current) return;
    // draftRef is the source of truth (computed synchronously here, not in a
    // setDraft updater) so the live stream below always reads this move.
    const next: DraftShape =
      current.kind === "path" ? { ...current, points: [...current.points, point.x, point.y] } : { ...current, current: point };
    draftRef.current = next;
    setDraft(next);
    streamDraft(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- streamDraft only reads refs + the stable props listed
  }, [tool, pageId, userId, sendLaser, getWorldPointer, sendDraft, strokeColor, strokeWidth, canEdit, sendOp]);

  /**
   * Streams the in-progress stroke/shape to everyone else (throttled), so
   * writing shows up live instead of only after pen-up + the server's DB
   * write. Paths send only the points added since the last message.
   */
  function streamDraft(force: boolean) {
    const d = draftRef.current;
    if (!d || d.kind === "marquee" || !pageId || !sendDraft) return;
    const now = performance.now();
    if (!force && now - lastDraftSampleRef.current < DRAFT_SAMPLE_INTERVAL_MS) return;
    lastDraftSampleRef.current = now;
    const isHighlighter = tool === "highlighter";
    const style: DraftStyle = {
      stroke: strokeColor,
      strokeWidth: d.kind === "path" && isHighlighter ? strokeWidth * 3 : strokeWidth,
      opacity: d.kind === "path" && isHighlighter ? 0.35 : 1,
    };
    if (d.kind === "path") {
      while (draftSentCountRef.current < d.points.length) {
        const from = draftSentCountRef.current;
        const chunk = d.points.slice(from, from + MAX_DRAFT_CHUNK);
        draftSentCountRef.current = from + chunk.length;
        sendDraft(pageId, d.id, "path", chunk, from === 0 ? style : undefined);
      }
      return;
    }
    // Arrows preview for others as a plain line (the WS server's draft
    // kinds are path/rect/line/text); the arrowhead appears on commit.
    sendDraft(pageId, d.id, d.kind === "arrow" ? "line" : d.kind, [d.start.x, d.start.y, d.current.x, d.current.y], style);
  }

  const handlePointerUp = useCallback((e: KonvaEventObject<PointerEvent>) => {
    if (isForeignPointer(e.evt)) return;
    activePointerRef.current = null;
    if (eraseRef.current) {
      const erase = eraseRef.current;
      eraseRef.current = null;
      drawingRef.current = false;
      // A plain tap that hit no ink may erase an image/PDF page under it —
      // swipes never do, so a worksheet can't be wiped by accident.
      if (!erase.moved && erase.erased.length === 0) {
        erase.erased.push(...eraseAt(erase.start, erase.start, true, true));
      }
      if (erase.erased.length) useWhiteboardStore.getState().recordDeletes(erase.erased);
      return;
    }
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const current = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (!current) return;

    // Everything below is a genuine side effect (setSelectedIds, commitDraft
    // -> createObjectLocal/sendOp) — it must run as plain event-handler code,
    // never inside the setDraft updater above (see draftRef's comment).
    if (current.kind === "marquee") {
      const dx = Math.abs(current.current.x - current.start.x);
      const dy = Math.abs(current.current.y - current.start.y);
      if (dx < MARQUEE_DRAG_THRESHOLD && dy < MARQUEE_DRAG_THRESHOLD) {
        // A plain click on empty canvas — deselect everything.
        clearSelection();
        return;
      }
      const box = {
        x: Math.min(current.start.x, current.current.x),
        y: Math.min(current.start.y, current.current.y),
        width: dx,
        height: dy,
      };
      const objects = useWhiteboardStore.getState().objects;
      const matched = Object.values(objects)
        .filter((object) => rectsIntersect(box, getObjectBounds(object)))
        .map((object) => object.id);
      setSelectedIds(matched);
      return;
    }

    if (pageId) {
      streamDraft(true); // flush the tail of the stroke before it's committed
      const created = commitDraft(current, {
        tool,
        scale: stageRef.current?.scaleX() ?? 1,
        strokeColor,
        strokeWidth,
        pageId,
        createObjectLocal,
        sendOp,
        onCreated: setSelected,
      });
      // Others keep showing the finished preview until the saved object
      // (same id) arrives; a discarded stray click removes it right away.
      sendDraftEnd?.(current.id, !created);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- streamDraft only reads refs + the props listed
  }, [pageId, tool, strokeColor, strokeWidth, createObjectLocal, sendOp, setSelected, setSelectedIds, clearSelection, sendDraft, sendDraftEnd, canEdit]);

  // The browser took the pointer away (palm turned into a system gesture,
  // tab switch, …). A finger stroke is thrown away; a pen/mouse stroke is
  // kept as far as it got.
  const handlePointerCancel = useCallback(
    (e: KonvaEventObject<PointerEvent>) => {
      if (isForeignPointer(e.evt)) return;
      if (inputKindOf(e.evt) === "touch") abortGesture();
      else handlePointerUp(e);
    },
    [abortGesture, handlePointerUp],
  );

  // Text tool: stop the press that opens a text box from also moving focus
  // off it (focus moves on the compatibility mousedown/touchstart, which
  // pointerdown's preventDefault doesn't reliably cancel).
  const keepTextFocus = useCallback(
    (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
      if (canEdit && tool === "text" && !shouldRejectInput(e.evt, tool)) e.evt.preventDefault();
    },
    [canEdit, tool],
  );

  const handleWheel = useCallback((e: KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    if (isLockedToPresenter) return; // following — the presenter's broadcast drives the transform, not local input
    const stage = stageRef.current;
    if (!stage) return;

    // Matches Figma/Excalidraw/Miro: plain wheel/trackpad scroll pans the
    // board (this is what "scrollable up and down" means for an infinite
    // canvas — there's no scrollbar, panning IS the scroll). Zooming only
    // happens with Ctrl/Cmd held, which is also how browsers report a
    // trackpad pinch-to-zoom gesture (synthetic wheel event, ctrlKey=true) —
    // so pinch-zoom keeps working without a dedicated gesture handler.
    const isZoomGesture = e.evt.ctrlKey || e.evt.metaKey;

    if (!isZoomGesture) {
      setStageTransform((current) => ({
        ...current,
        x: current.x - e.evt.deltaX,
        y: current.y - e.evt.deltaY,
      }));
      return;
    }

    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    setStageTransform((current) => {
      // Scale the zoom step by gesture intensity (deltaY magnitude) instead
      // of a fixed step — a light trackpad pinch nudges the zoom, a sharp
      // one jumps further, which reads as smooth rather than a fixed tick
      // regardless of how hard the user pinched.
      const intensity = Math.min(Math.abs(e.evt.deltaY), 100) / 100;
      const factor = 1 + intensity * (ZOOM_STEP - 1) * 4;
      const direction = e.evt.deltaY > 0 ? -1 : 1;
      const newScale = clamp(current.scale * (direction > 0 ? 1 / factor : factor), MIN_ZOOM, MAX_ZOOM);
      const worldPoint = { x: (pointer.x - current.x) / current.scale, y: (pointer.y - current.y) / current.scale };
      return { scale: newScale, x: pointer.x - worldPoint.x * newScale, y: pointer.y - worldPoint.y * newScale };
    });
  }, [isLockedToPresenter]);

  useImperativeHandle(ref, () => ({
    getSnapshot: () => {
      const stage = stageRef.current;
      if (!stage) return null;
      // Notes are made from the board's real colours: briefly render light
      // (synchronously — Konva redraws from the committed node attrs), then
      // flatten onto white so the image never has a transparent background.
      const wasDark = useBoardThemeStore.getState().dark;
      if (wasDark) flushSync(() => useBoardThemeStore.setState({ dark: false }));
      try {
        const board = stage.toCanvas({ pixelRatio: 2 });
        const out = document.createElement("canvas");
        out.width = board.width;
        out.height = board.height;
        const ctx = out.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = BOARD_BG.light;
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(board, 0, 0);
        return out.toDataURL("image/png");
      } finally {
        if (wasDark) useBoardThemeStore.setState({ dark: true });
      }
    },
  }));

  const isPanning = tool === "pan";

  return (
    // touch-action: none — a palm or finger on the board must never scroll or
    // zoom the page underneath it.
    <div
      ref={containerRef}
      className="absolute inset-0 touch-none overflow-hidden transition-colors"
      style={{ backgroundColor: dark ? BOARD_BG.dark : BOARD_BG.light }}
    >
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        x={displayTransform.x}
        y={displayTransform.y}
        scaleX={displayTransform.scale}
        scaleY={displayTransform.scale}
        draggable={isPanning && !isLockedToPresenter}
        onDragEnd={(e) => {
          if (!isPanning || isLockedToPresenter) return;
          setStageTransform((current) => ({ ...current, x: e.target.x(), y: e.target.y() }));
        }}
        onWheel={handleWheel}
        // Pointer events (not mouse/touch) so every gesture knows whether it
        // came from a pen, a finger or a mouse — that's what palm rejection
        // keys on. Mouse/touch handlers below only guard text-box focus.
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={() => moveEraserCursor(null)}
        onMouseDown={keepTextFocus}
        onTouchStart={keepTextFocus}
        style={{ cursor: cursorFor(tool) }}
      >
        <Layer>
          <ObjectLayer
            pageId={pageId}
            canEdit={canEdit}
            sendOp={sendOp}
            onEditText={editTextObject}
            editingTextId={textEdit && !textEdit.isNew ? textEdit.id : null}
          />
          <SelectionOverlay canEdit={canEdit} />
          <EditHandles pageId={pageId} canEdit={canEdit} scale={displayTransform.scale} sendOp={sendOp} />
          <RemoteDraftLayer pageId={pageId} />
          <DraftPreview draft={draft} strokeColor={inkFor(strokeColor, dark)} strokeWidth={strokeWidth} tool={tool} />
        </Layer>
        {/* Its own layer so the ~60fps glow animation only redraws this,
            never the (potentially large) content layer above. */}
        <LaserLayer />
        {/* Eraser size preview — its own layer so following the pointer
            never redraws the board content. */}
        <Layer listening={false}>
          <Circle
            ref={eraserCursorRef}
            radius={ERASER_RADIUS_PX}
            stroke={dark ? "rgba(255,255,255,0.75)" : "rgba(17,17,17,0.6)"}
            fill={dark ? "rgba(255,255,255,0.08)" : "rgba(17,17,17,0.05)"}
            visible={false}
          />
        </Layer>
      </Stage>
      {textEdit ? (
        <textarea
          key={textEdit.id}
          ref={textAreaRef}
          autoFocus
          value={textEdit.text}
          wrap="off"
          spellCheck={false}
          aria-label="Board text"
          placeholder="Type…"
          onChange={(e) => {
            const next = { ...textEdit, text: e.target.value };
            textEditRef.current = next;
            setTextEdit(next);
            streamText(next);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
              e.preventDefault();
              commitText();
            }
          }}
          onBlur={commitText}
          className="absolute z-10 resize-none overflow-hidden whitespace-pre border-0 bg-transparent p-0 outline-none placeholder:text-current placeholder:opacity-30"
          style={{
            left: textEdit.x * displayTransform.scale + displayTransform.x,
            top: textEdit.y * displayTransform.scale + displayTransform.y,
            fontFamily: HANDWRITING_FONT,
            fontSize: textEdit.fontSize * displayTransform.scale,
            lineHeight: TEXT_LINE_HEIGHT,
            color: inkFor(textEdit.color, dark),
            caretColor: inkFor(textEdit.color, dark),
          }}
        />
      ) : null}
    </div>
  );
});

/** Width/height of handwritten text exactly as Konva will draw it. */
function measureText(text: string, fontSize: number): { width: number; height: number } {
  const node = new Konva.Text({ text: text || " ", fontSize, fontFamily: HANDWRITING_FONT, lineHeight: TEXT_LINE_HEIGHT });
  const size = { width: Math.ceil(node.width()), height: Math.ceil(node.height()) };
  node.destroy();
  return size;
}

function DraftPreview({
  draft,
  strokeColor,
  strokeWidth,
  tool,
}: {
  draft: DraftShape;
  strokeColor: string;
  strokeWidth: number;
  tool: string;
}) {
  if (!draft) return null;

  if (draft.kind === "path") {
    const isHighlighter = tool === "highlighter";
    return (
      <Line
        points={draft.points}
        stroke={strokeColor}
        strokeWidth={isHighlighter ? strokeWidth * 3 : strokeWidth}
        opacity={isHighlighter ? 0.35 : 1}
        lineCap="round"
        lineJoin="round"
        listening={false}
      />
    );
  }

  if (draft.kind === "rect") {
    return (
      <Rect
        x={Math.min(draft.start.x, draft.current.x)}
        y={Math.min(draft.start.y, draft.current.y)}
        width={Math.abs(draft.current.x - draft.start.x)}
        height={Math.abs(draft.current.y - draft.start.y)}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        dash={[4, 4]}
        listening={false}
      />
    );
  }

  if (draft.kind === "marquee") {
    return (
      <Rect
        x={Math.min(draft.start.x, draft.current.x)}
        y={Math.min(draft.start.y, draft.current.y)}
        width={Math.abs(draft.current.x - draft.start.x)}
        height={Math.abs(draft.current.y - draft.start.y)}
        fill="rgba(122, 156, 31, 0.08)"
        stroke="#7A9C1F"
        strokeWidth={1}
        listening={false}
      />
    );
  }

  if (draft.kind === "arrow") {
    const head = arrowHeadSize(strokeWidth);
    return (
      <Arrow
        points={[draft.start.x, draft.start.y, draft.current.x, draft.current.y]}
        stroke={strokeColor}
        fill={strokeColor}
        strokeWidth={strokeWidth}
        pointerLength={head}
        pointerWidth={head}
        lineCap="round"
        lineJoin="round"
        listening={false}
      />
    );
  }

  return (
    <Line
      points={[draft.start.x, draft.start.y, draft.current.x, draft.current.y]}
      stroke={strokeColor}
      strokeWidth={strokeWidth}
      dash={[4, 4]}
      listening={false}
    />
  );
}

/** Creates the object for a finished draft. Returns false when the gesture was too small to keep. */
function commitDraft(
  draft: Exclude<DraftShape, null | { kind: "marquee" }>,
  ctx: {
    tool: string;
    /** Current zoom — smart ink's size thresholds are in screen pixels. */
    scale: number;
    strokeColor: string;
    strokeWidth: number;
    pageId: string;
    createObjectLocal: (object: WhiteboardObjectRecord) => void;
    sendOp: (opType: WhiteboardOperationType, pageId: string | null, payload: unknown) => void;
    onCreated: (id: string) => void;
  },
): boolean {
  const id = draft.id;
  // createdById is a transient placeholder for the local optimistic copy —
  // it's not read by any renderer, and gets overwritten with the real
  // actor id the moment the server's OBJECT_CREATE confirmation arrives
  // (see useWhiteboardSocket's applyIncomingOp).
  const createdById = "";
  // One more than the current highest zIndex — new objects always land on
  // top. Never Date.now(): zIndex is a Postgres 32-bit integer column and
  // a millisecond timestamp (~1.7 trillion) overflows it outright.
  const zIndex = nextZIndex();

  if (draft.kind === "path") {
    if (draft.points.length < 4) return false; // fewer than 2 points isn't a stroke
    const isHighlighter = ctx.tool === "highlighter";

    // Smart ink: smooth the stroke, or — pen only, larger strokes only —
    // replace a recognisable line/circle/rectangle/triangle with a clean one.
    // Same id either way, so everyone's live preview hands off seamlessly.
    let points = draft.points;
    let tension = 0;
    if (useSmartInkStore.getState().enabled) {
      const ink = beautifyStroke(draft.points, { scale: ctx.scale, snapShapes: !isHighlighter });
      if (ink.kind === "line") {
        const dx = ink.x2 - ink.x1;
        const dy = ink.y2 - ink.y1;
        const object: WhiteboardObjectRecord = {
          id,
          type: "LINE",
          x: ink.x1,
          y: ink.y1,
          width: Math.abs(dx),
          height: Math.abs(dy),
          rotation: 0,
          zIndex,
          data: { points: [0, 0, dx, dy], stroke: ctx.strokeColor, strokeWidth: ctx.strokeWidth },
          createdById,
        };
        ctx.createObjectLocal(object);
        ctx.sendOp("OBJECT_CREATE", ctx.pageId, toCreatePayload(object));
        return true;
      }
      if (ink.kind === "rect") {
        const object: WhiteboardObjectRecord = {
          id,
          type: "RECTANGLE",
          x: ink.x,
          y: ink.y,
          width: ink.width,
          height: ink.height,
          rotation: 0,
          zIndex,
          data: { stroke: ctx.strokeColor, strokeWidth: ctx.strokeWidth },
          createdById,
        };
        ctx.createObjectLocal(object);
        ctx.sendOp("OBJECT_CREATE", ctx.pageId, toCreatePayload(object));
        return true;
      }
      points = ink.points;
      tension = ink.tension;
    }

    const bounds = pathBounds(points);
    const object: WhiteboardObjectRecord = {
      id,
      type: "PATH",
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      rotation: 0,
      zIndex,
      data: {
        points: toRelativePoints(points, bounds.x, bounds.y),
        tension: tension || undefined,
        stroke: ctx.strokeColor,
        strokeWidth: isHighlighter ? ctx.strokeWidth * 3 : ctx.strokeWidth,
        opacity: isHighlighter ? 0.35 : 1,
        composite: isHighlighter ? "multiply" : undefined,
      },
      createdById,
    };
    ctx.createObjectLocal(object);
    ctx.sendOp("OBJECT_CREATE", ctx.pageId, toCreatePayload(object));
    return true;
  }

  const width = draft.current.x - draft.start.x;
  const height = draft.current.y - draft.start.y;
  if (Math.abs(width) < 2 && Math.abs(height) < 2) return false; // ignore a stray click

  if (draft.kind === "rect") {
    const object: WhiteboardObjectRecord = {
      id,
      type: "RECTANGLE",
      x: Math.min(draft.start.x, draft.current.x),
      y: Math.min(draft.start.y, draft.current.y),
      width: Math.abs(width),
      height: Math.abs(height),
      rotation: 0,
      zIndex,
      data: { stroke: ctx.strokeColor, strokeWidth: ctx.strokeWidth },
      createdById,
    };
    ctx.createObjectLocal(object);
    ctx.sendOp("OBJECT_CREATE", ctx.pageId, toCreatePayload(object));
    return true;
  }

  const object: WhiteboardObjectRecord = {
    id,
    type: draft.kind === "arrow" ? "ARROW" : "LINE",
    x: draft.start.x,
    y: draft.start.y,
    width: Math.abs(width),
    height: Math.abs(height),
    rotation: 0,
    zIndex,
    data: { points: [0, 0, width, height], stroke: ctx.strokeColor, strokeWidth: ctx.strokeWidth },
    createdById,
  };
  ctx.createObjectLocal(object);
  ctx.sendOp("OBJECT_CREATE", ctx.pageId, toCreatePayload(object));
  return true;
}

function toCreatePayload(object: WhiteboardObjectRecord): ObjectCreatePayload {
  return {
    id: object.id,
    type: object.type,
    x: object.x,
    y: object.y,
    width: object.width,
    height: object.height,
    rotation: object.rotation,
    zIndex: object.zIndex,
    data: object.data,
  };
}

function pathBounds(points: number[]): { x: number; y: number; width: number; height: number } {
  let minX = points[0];
  let maxX = points[0];
  let minY = points[1];
  let maxY = points[1];
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]);
    maxX = Math.max(maxX, points[i]);
    minY = Math.min(minY, points[i + 1]);
    maxY = Math.max(maxY, points[i + 1]);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function toRelativePoints(points: number[], originX: number, originY: number): number[] {
  const relative: number[] = [];
  for (let i = 0; i < points.length; i += 2) {
    relative.push(points[i] - originX, points[i + 1] - originY);
  }
  return relative;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rectsIntersect(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function cursorFor(tool: string): string {
  if (tool === "pan") return "grab";
  if (tool === "select") return "default";
  // The eraser circle (see moveEraserCursor) is the pointer.
  if (tool === "eraser") return "none";
  // The glowing head dot (see LaserLayer) is the pointer while this tool is
  // active — an OS cursor on top of it would fight the "clean" laser look.
  if (tool === "laser") return "none";
  return "crosshair";
}
