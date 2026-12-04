"use client";

import { Line } from "react-konva";
import type { KonvaEventObject } from "konva/lib/Node";
import type { WhiteboardObjectRecord } from "../../state/undoRedoStack";
import { compositeFor, inkFor, useBoardThemeStore } from "../../state/boardTheme";

type Props = {
  object: WhiteboardObjectRecord;
  draggable: boolean;
  onMouseDown: (e: KonvaEventObject<MouseEvent>) => void;
  onTouchStart: (e: KonvaEventObject<TouchEvent>) => void;
  onDragStart: () => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: (x: number, y: number) => void;
};

export function PathRenderer({ object, draggable, onMouseDown, onTouchStart, onDragStart, onDragMove, onDragEnd }: Props) {
  const points = (object.data.points as number[]) ?? [];
  const dark = useBoardThemeStore((s) => s.dark);
  const stroke = inkFor((object.data.stroke as string) ?? "#111111", dark);
  const strokeWidth = (object.data.strokeWidth as number) ?? 4;
  const opacity = (object.data.opacity as number) ?? 1;
  // Smart-ink strokes are stored as fewer points drawn as a smooth curve.
  const tension = (object.data.tension as number) ?? 0;
  const composite = compositeFor(object.data.composite as GlobalCompositeOperation | undefined, dark);

  return (
    <Line
      id={object.id}
      x={object.x}
      y={object.y}
      points={points}
      stroke={stroke}
      strokeWidth={strokeWidth}
      opacity={opacity}
      tension={tension}
      lineCap="round"
      lineJoin="round"
      globalCompositeOperation={composite}
      draggable={draggable}
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
      onDragStart={onDragStart}
      onDragMove={(e: KonvaEventObject<DragEvent>) => onDragMove(e.target.x(), e.target.y())}
      onDragEnd={(e: KonvaEventObject<DragEvent>) => onDragEnd(e.target.x(), e.target.y())}
    />
  );
}
