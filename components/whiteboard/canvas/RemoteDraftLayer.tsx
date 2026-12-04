"use client";

import { useEffect } from "react";
import { Line, Rect, Text } from "react-konva";
import { useRemoteDraftStore } from "../state/remoteDraftStore";
import { HANDWRITING_FONT, TEXT_LINE_HEIGHT } from "../fonts";
import { inkFor, useBoardThemeStore } from "../state/boardTheme";

/**
 * Other participants' strokes/shapes while they are still being drawn
 * (streamed "draft" messages — see state/remoteDraftStore.ts). Styled like
 * the saved object (PathRenderer / ShapeRenderer) so the hand-off when the
 * persisted OBJECT_CREATE lands is seamless.
 */
export function RemoteDraftLayer({ pageId }: { pageId: string | null }) {
  const drafts = useRemoteDraftStore((s) => s.drafts);
  const prune = useRemoteDraftStore((s) => s.prune);
  const dark = useBoardThemeStore((s) => s.dark);

  useEffect(() => {
    const timer = setInterval(() => prune(Date.now()), 2000);
    return () => clearInterval(timer);
  }, [prune]);

  return (
    <>
      {Object.entries(drafts).map(([id, d]) => {
        if (d.pageId !== pageId || d.points.length < 2) return null;
        if (d.kind === "path") {
          return (
            <Line
              key={id}
              points={d.points}
              stroke={inkFor(d.style.stroke, dark)}
              strokeWidth={d.style.strokeWidth}
              opacity={d.style.opacity}
              globalCompositeOperation={d.style.opacity < 1 && !dark ? "multiply" : undefined}
              lineCap="round"
              lineJoin="round"
              listening={false}
            />
          );
        }
        if (d.kind === "text") {
          // Live typing — someone is writing (or editing) this text right now.
          return (
            <Text
              key={id}
              x={d.points[0]}
              y={d.points[1]}
              text={d.text ?? ""}
              fontSize={d.fontSize ?? 28}
              fontFamily={HANDWRITING_FONT}
              lineHeight={TEXT_LINE_HEIGHT}
              fill={inkFor(d.style.stroke, dark)}
              listening={false}
            />
          );
        }
        const [x1, y1, x2, y2] = d.points;
        if (x2 === undefined || y2 === undefined) return null;
        if (d.kind === "rect") {
          return (
            <Rect
              key={id}
              x={Math.min(x1, x2)}
              y={Math.min(y1, y2)}
              width={Math.abs(x2 - x1)}
              height={Math.abs(y2 - y1)}
              stroke={inkFor(d.style.stroke, dark)}
              strokeWidth={d.style.strokeWidth}
              listening={false}
            />
          );
        }
        return (
          <Line
            key={id}
            points={[x1, y1, x2, y2]}
            stroke={inkFor(d.style.stroke, dark)}
            strokeWidth={d.style.strokeWidth}
            lineCap="round"
            listening={false}
          />
        );
      })}
    </>
  );
}
