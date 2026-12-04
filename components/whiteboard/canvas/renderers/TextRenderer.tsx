"use client";

import { Text } from "react-konva";
import type { KonvaEventObject } from "konva/lib/Node";
import type { WhiteboardObjectRecord } from "../../state/undoRedoStack";
import { HANDWRITING_FONT, TEXT_LINE_HEIGHT } from "../../fonts";
import { inkFor, useBoardThemeStore } from "../../state/boardTheme";

type Props = {
  object: WhiteboardObjectRecord;
  draggable: boolean;
  /** Hidden while it's being edited (locally or live by someone else) so it isn't drawn twice. */
  hidden?: boolean;
  /** Changes once the web font has loaded so Konva re-measures with it. */
  fontReady: boolean;
  onMouseDown: (e: KonvaEventObject<MouseEvent>) => void;
  onTouchStart: (e: KonvaEventObject<TouchEvent>) => void;
  onDragStart: () => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: (x: number, y: number) => void;
  onEdit: () => void;
};

/** TEXT objects — handwritten font, multi-line, data: { text, fontSize, fill }. */
export function TextRenderer({
  object,
  draggable,
  hidden,
  fontReady,
  onMouseDown,
  onTouchStart,
  onDragStart,
  onDragMove,
  onDragEnd,
  onEdit,
}: Props) {
  const text = (object.data.text as string) ?? "";
  const fontSize = (object.data.fontSize as number) ?? 28;
  const dark = useBoardThemeStore((s) => s.dark);
  const fill = inkFor((object.data.fill as string) ?? "#111111", dark);

  return (
    <Text
      id={object.id}
      // Remount once the font is ready — Konva caches glyph metrics per node.
      key={fontReady ? "font-ready" : "font-pending"}
      x={object.x}
      y={object.y}
      rotation={object.rotation}
      text={text}
      fontSize={fontSize}
      fontFamily={HANDWRITING_FONT}
      lineHeight={TEXT_LINE_HEIGHT}
      fill={fill}
      visible={!hidden}
      draggable={draggable}
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
      onDblClick={onEdit}
      onDblTap={onEdit}
      onDragStart={onDragStart}
      onDragMove={(e) => onDragMove(e.target.x(), e.target.y())}
      onDragEnd={(e) => onDragEnd(e.target.x(), e.target.y())}
    />
  );
}
