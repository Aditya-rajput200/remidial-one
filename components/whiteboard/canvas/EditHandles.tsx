"use client";

import { useEffect, useRef } from "react";
import { Circle, Transformer } from "react-konva";
import Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import { useWhiteboardStore } from "../state/whiteboardStore";
import type { WhiteboardObjectRecord } from "../state/undoRedoStack";
import type { WhiteboardOperationType } from "@/lib/whiteboard/protocol";
import { HANDWRITING_FONT, TEXT_LINE_HEIGHT } from "../fonts";

const HANDLE_COLOR = "#7A9C1F";
const HANDLE_RADIUS = 7; // screen px — divided by the zoom so it stays the same size
const MIN_SIZE = 8; // world px
const MIN_FONT = 10;
const MAX_FONT = 200;

type Props = {
  pageId: string | null;
  canEdit: boolean;
  scale: number;
  sendOp: (opType: WhiteboardOperationType, pageId: string | null, payload: unknown) => void;
};

/** Object types that get on-canvas edit handles when they're the only thing selected. */
export function hasEditHandles(object: WhiteboardObjectRecord | undefined): boolean {
  return Boolean(object && ["LINE", "ARROW", "RECTANGLE", "IMAGE", "TEXT"].includes(object.type));
}

/**
 * Direct-manipulation handles for the single selected object (Select tool):
 *  - LINE / ARROW: a dot on each end — drag to stretch, shorten or re-aim.
 *  - RECTANGLE / IMAGE: resize handles (images keep their aspect ratio).
 *  - TEXT: corner handles scale the font size (double-click / Enter edits the words).
 *
 * Live feedback during the drag is local and has no undo entry; on release it
 * becomes ONE undo step + one OBJECT_UPDATE, the same pattern as moving.
 */
export function EditHandles({ pageId, canEdit, scale, sendOp }: Props) {
  const tool = useWhiteboardStore((s) => s.tool);
  const selectedIds = useWhiteboardStore((s) => s.selectedIds);
  const objects = useWhiteboardStore((s) => s.objects);

  const object = selectedIds.length === 1 ? objects[selectedIds[0]] : undefined;
  if (!canEdit || tool !== "select" || !object || !hasEditHandles(object)) return null;

  if (object.type === "LINE" || object.type === "ARROW") {
    return <EndpointHandles key={object.id} object={object} pageId={pageId} scale={scale} sendOp={sendOp} />;
  }
  return <ResizeHandles key={object.id} object={object} pageId={pageId} sendOp={sendOp} />;
}

// ---------------------------------------------------------------------------

function EndpointHandles({
  object,
  pageId,
  scale,
  sendOp,
}: {
  object: WhiteboardObjectRecord;
  pageId: string | null;
  scale: number;
  sendOp: Props["sendOp"];
}) {
  const originalRef = useRef<WhiteboardObjectRecord | null>(null);
  const points = (object.data.points as number[]) ?? [0, 0, 0, 0];
  const start = { x: object.x + points[0], y: object.y + points[1] };
  const end = { x: object.x + points[2], y: object.y + points[3] };

  /** Normalised geometry for a segment: origin at the start, end relative to it. */
  function segment(a: { x: number; y: number }, b: { x: number; y: number }): Partial<WhiteboardObjectRecord> {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return { x: a.x, y: a.y, width: Math.abs(dx), height: Math.abs(dy), data: { ...object.data, points: [0, 0, dx, dy] } };
  }

  function onDragStart(e: KonvaEventObject<DragEvent>) {
    e.cancelBubble = true;
    originalRef.current = useWhiteboardStore.getState().objects[object.id] ?? null;
  }

  function onDragMove(which: "start" | "end", e: KonvaEventObject<DragEvent>) {
    e.cancelBubble = true;
    const original = originalRef.current;
    if (!original) return;
    const p = (original.data.points as number[]) ?? [0, 0, 0, 0];
    const a = which === "start" ? { x: e.target.x(), y: e.target.y() } : { x: original.x + p[0], y: original.y + p[1] };
    const b = which === "end" ? { x: e.target.x(), y: e.target.y() } : { x: original.x + p[2], y: original.y + p[3] };
    useWhiteboardStore.getState().upsertObjectLocal({ ...original, ...segment(a, b) });
  }

  function onDragEnd(e: KonvaEventObject<DragEvent>) {
    e.cancelBubble = true;
    const original = originalRef.current;
    originalRef.current = null;
    if (!original) return;
    const current = useWhiteboardStore.getState().objects[object.id];
    if (!current) return;
    const changes = { x: current.x, y: current.y, width: current.width, height: current.height, data: current.data };
    commit(original, changes, pageId, sendOp);
  }

  const radius = HANDLE_RADIUS / scale;
  const common = {
    radius,
    fill: "#ffffff",
    stroke: HANDLE_COLOR,
    strokeWidth: 2 / scale,
    hitStrokeWidth: 12 / scale, // bigger target for fingers/pens
    draggable: true,
    onDragStart,
    onDragEnd,
    onMouseEnter: (e: KonvaEventObject<MouseEvent>) => setCursor(e, "move"),
    onMouseLeave: (e: KonvaEventObject<MouseEvent>) => setCursor(e, "default"),
  };

  return (
    <>
      <Circle {...common} x={start.x} y={start.y} onDragMove={(e) => onDragMove("start", e)} />
      <Circle {...common} x={end.x} y={end.y} onDragMove={(e) => onDragMove("end", e)} />
    </>
  );
}

// ---------------------------------------------------------------------------

function ResizeHandles({
  object,
  pageId,
  sendOp,
}: {
  object: WhiteboardObjectRecord;
  pageId: string | null;
  sendOp: Props["sendOp"];
}) {
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const isText = object.type === "TEXT";
  const keepRatio = isText || object.type === "IMAGE";

  // Attach to the object's Konva node (renderers set id={object.id}). Re-run
  // when the object changes — e.g. TextRenderer remounts once the font loads.
  useEffect(() => {
    const transformer = transformerRef.current;
    const node = transformer?.getStage()?.findOne(`#${object.id}`);
    if (!transformer) return;
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [object]);

  function onTransformEnd() {
    const node = transformerRef.current?.nodes()[0];
    const original = useWhiteboardStore.getState().objects[object.id];
    if (!node || !original) return;

    const scaleX = node.scaleX();
    const scaleY = node.scaleY();
    node.scaleX(1);
    node.scaleY(1);

    let changes: Partial<WhiteboardObjectRecord>;
    if (isText) {
      const fontSize = clamp(Math.round(((original.data.fontSize as number) ?? 28) * scaleY), MIN_FONT, MAX_FONT);
      const size = measureText((original.data.text as string) ?? "", fontSize);
      changes = { x: node.x(), y: node.y(), width: size.width, height: size.height, data: { ...original.data, fontSize } };
    } else {
      changes = {
        x: node.x(),
        y: node.y(),
        width: Math.max(MIN_SIZE, node.width() * scaleX),
        height: Math.max(MIN_SIZE, node.height() * scaleY),
      };
    }
    commit(original, changes, pageId, sendOp);
  }

  return (
    <Transformer
      ref={transformerRef}
      rotateEnabled={false}
      keepRatio={keepRatio}
      flipEnabled={false}
      enabledAnchors={
        keepRatio
          ? ["top-left", "top-right", "bottom-left", "bottom-right"]
          : ["top-left", "top-center", "top-right", "middle-left", "middle-right", "bottom-left", "bottom-center", "bottom-right"]
      }
      anchorSize={12}
      anchorCornerRadius={6}
      anchorStroke={HANDLE_COLOR}
      anchorStrokeWidth={2}
      anchorFill="#ffffff"
      borderStroke={HANDLE_COLOR}
      borderDash={[6, 4]}
      padding={4}
      ignoreStroke
      boundBoxFunc={(oldBox, newBox) => (newBox.width < MIN_SIZE || newBox.height < MIN_SIZE ? oldBox : newBox)}
      onTransformEnd={onTransformEnd}
    />
  );
}

// ---------------------------------------------------------------------------

/** One undo step + one wire op for a finished handle gesture. */
function commit(
  original: WhiteboardObjectRecord,
  changes: Partial<WhiteboardObjectRecord>,
  pageId: string | null,
  sendOp: Props["sendOp"],
) {
  const store = useWhiteboardStore.getState();
  // Put the pre-gesture state back first so the undo entry's "before" is
  // the real starting point, not the last live-preview frame.
  store.upsertObjectLocal(original);
  store.updateObjectLocal(original.id, changes);
  sendOp("OBJECT_UPDATE", pageId, { id: original.id, type: original.type, changes });
}

function measureText(text: string, fontSize: number) {
  const node = new Konva.Text({ text: text || " ", fontSize, fontFamily: HANDWRITING_FONT, lineHeight: TEXT_LINE_HEIGHT });
  const size = { width: Math.ceil(node.width()), height: Math.ceil(node.height()) };
  node.destroy();
  return size;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function setCursor(e: KonvaEventObject<MouseEvent>, cursor: string) {
  const container = e.target.getStage()?.container();
  if (container) container.style.cursor = cursor;
}
