"use client";

import {
  ArrowUpRight,
  Eraser,
  Flashlight,
  Hand,
  Highlighter,
  Loader2,
  Minus,
  Moon,
  MousePointer2,
  Pencil,
  PenTool,
  Presentation,
  Redo2,
  Sparkles,
  Sun,
  Square,
  Type,
  Undo2,
  Upload,
  WandSparkles,
} from "lucide-react";
import clsx from "clsx";
import { useWhiteboardStore, type WhiteboardTool } from "./state/whiteboardStore";
import { HANDWRITING_FONT, TEXT_SIZES } from "./fonts";
import { usePalmRejectionStore } from "./state/palmRejection";
import { inkFor, useBoardThemeStore } from "./state/boardTheme";
import { useSmartInkStore } from "./state/smartInkStore";

// Keys mirror WhiteboardPanel's SHORTCUT_TOOLS map — shown here so the
// shortcuts are discoverable instead of hidden trivia.
const DRAW_TOOLS: { id: WhiteboardTool; label: string; key: string; icon: typeof MousePointer2 }[] = [
  { id: "select", label: "Select", key: "V", icon: MousePointer2 },
  { id: "pan", label: "Pan", key: "H", icon: Hand },
  { id: "pen", label: "Pen", key: "P", icon: Pencil },
  { id: "highlighter", label: "Highlighter", key: "G", icon: Highlighter },
  { id: "eraser", label: "Eraser", key: "E", icon: Eraser },
  { id: "rectangle", label: "Rectangle", key: "R", icon: Square },
  { id: "line", label: "Line", key: "L", icon: Minus },
  { id: "arrow", label: "Arrow", key: "A", icon: ArrowUpRight },
  { id: "text", label: "Text", key: "T", icon: Type },
  { id: "laser", label: "Laser pointer", key: "K", icon: Flashlight },
];

const STROKE_COLORS = ["#111111", "#DC2626", "#2563EB", "#16A34A", "#EA580C"];

type Props = {
  canEdit: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onInsertFile: () => void;
  isMentor?: boolean;
  isGeneratingNotes?: boolean;
  onGenerateNotes?: () => void;
  isPresenting?: boolean;
  onTogglePresent?: () => void;
};

function Divider() {
  const dark = useBoardThemeStore((s) => s.dark);
  return <div className={clsx("mx-1 h-6 w-px shrink-0", dark ? "bg-white/[0.12]" : "bg-black/[0.08]")} />;
}

function ToolButton({
  label,
  shortcut,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const dark = useBoardThemeStore((s) => s.dark);
  return (
    <button
      type="button"
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        "flex h-10 w-10 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-30",
        active
          ? "bg-[#C4EE40] text-black shadow-sm"
          : dark
            ? "text-white/65 hover:bg-white/[0.08] hover:text-white"
            : "text-black/60 hover:bg-black/[0.06] hover:text-black",
      )}
    >
      {children}
    </button>
  );
}

export function Toolbar({
  canEdit,
  onUndo,
  onRedo,
  onInsertFile,
  isMentor,
  isGeneratingNotes,
  onGenerateNotes,
  isPresenting,
  onTogglePresent,
}: Props) {
  const tool = useWhiteboardStore((s) => s.tool);
  const setTool = useWhiteboardStore((s) => s.setTool);
  const strokeColor = useWhiteboardStore((s) => s.strokeColor);
  const setStrokeColor = useWhiteboardStore((s) => s.setStrokeColor);
  const strokeWidth = useWhiteboardStore((s) => s.strokeWidth);
  const setStrokeWidth = useWhiteboardStore((s) => s.setStrokeWidth);
  const fontSize = useWhiteboardStore((s) => s.fontSize);
  const setFontSize = useWhiteboardStore((s) => s.setFontSize);
  const palmRejection = usePalmRejectionStore((s) => s.enabled);
  const setPalmRejection = usePalmRejectionStore((s) => s.setEnabled);
  const stylusDetected = usePalmRejectionStore((s) => s.stylusDetected);
  const palmLabel = palmRejection
    ? stylusDetected
      ? "Palm rejection on — pen detected, fingers ignored (click to draw with fingers)"
      : "Palm rejection on — resting palms are ignored (click to turn off)"
    : "Palm rejection off (click to turn on)";

  const smartInk = useSmartInkStore((s) => s.enabled);
  const setSmartInk = useSmartInkStore((s) => s.setEnabled);
  const dark = useBoardThemeStore((s) => s.dark);
  const toggleTheme = useBoardThemeStore((s) => s.toggle);

  const isText = tool === "text";
  const showStrokeOptions = tool === "pen" || tool === "highlighter" || tool === "rectangle" || tool === "line" || tool === "arrow" || isText;

  return (
    // Floats centered above the canvas, Excalidraw-style, instead of taking
    // up a fixed side column — the board itself renders full-bleed behind it.
    <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center px-3">
      <div
        className={clsx(
          "pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-2xl border px-2 py-1.5 shadow-lg backdrop-blur transition-colors",
          dark ? "border-white/[0.08] bg-neutral-900/95 shadow-black/40" : "border-black/[0.06] bg-white/95",
        )}
      >
        <div className="flex items-center gap-1">
          {DRAW_TOOLS.map(({ id, label, key, icon: Icon }) => (
            <ToolButton
              key={id}
              label={label}
              shortcut={key}
              active={tool === id}
              disabled={!canEdit}
              onClick={() => setTool(id)}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
            </ToolButton>
          ))}
        </div>

        <Divider />

        <ToolButton label="Add image or PDF" disabled={!canEdit} onClick={onInsertFile}>
          <Upload className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
        </ToolButton>

        <Divider />

        <div className="flex items-center gap-1">
          <ToolButton label="Undo" shortcut="Ctrl+Z" disabled={!canEdit} onClick={onUndo}>
            <Undo2 className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
          </ToolButton>
          <ToolButton label="Redo" shortcut="Ctrl+Shift+Z" disabled={!canEdit} onClick={onRedo}>
            <Redo2 className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
          </ToolButton>
          <ToolButton
            label={palmLabel}
            active={palmRejection}
            disabled={!canEdit}
            onClick={() => setPalmRejection(!palmRejection)}
          >
            <span className="relative">
              <PenTool className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
              {palmRejection && stylusDetected ? (
                <span
                  className={clsx("absolute -right-1 -top-1 h-2 w-2 rounded-full bg-emerald-500 ring-2", dark ? "ring-neutral-900" : "ring-white")}
                  aria-hidden
                />
              ) : null}
            </span>
          </ToolButton>
          <ToolButton
            label={
              smartInk
                ? "Smart ink on — pen strokes are smoothed and clear shapes snap clean (click to turn off)"
                : "Smart ink off — strokes are kept exactly as drawn (click to turn on)"
            }
            active={smartInk}
            disabled={!canEdit}
            onClick={() => setSmartInk(!smartInk)}
          >
            <WandSparkles className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
          </ToolButton>
          {/* Display-only: never changes the saved board, so view-only users can switch too. */}
          <ToolButton label={dark ? "Switch to light board" : "Switch to dark board"} onClick={toggleTheme}>
            {dark ? (
              <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
            ) : (
              <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
            )}
          </ToolButton>
        </div>

        {onTogglePresent && (
          <>
            <Divider />
            <ToolButton
              label={isPresenting ? "Stop presenting" : "Present"}
              active={isPresenting}
              disabled={!canEdit}
              onClick={onTogglePresent}
            >
              <Presentation className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
            </ToolButton>
          </>
        )}

        {isMentor && onGenerateNotes && (
          <>
            <Divider />
            <ToolButton
              label="Generate class notes"
              disabled={isGeneratingNotes}
              onClick={onGenerateNotes}
            >
              {isGeneratingNotes ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" strokeWidth={1.75} aria-hidden />
              ) : (
                <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
              )}
            </ToolButton>
          </>
        )}

        {showStrokeOptions && (
          <>
            <Divider />
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                {STROKE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Color ${color}`}
                    aria-pressed={strokeColor === color}
                    onClick={() => setStrokeColor(color)}
                    className={clsx(
                      "h-5 w-5 rounded-full ring-2 ring-offset-2 transition-shadow",
                      dark ? "ring-offset-neutral-900" : "ring-offset-white",
                      strokeColor === color ? (dark ? "ring-[#C4EE40]" : "ring-[#7A9C1F]") : "ring-transparent",
                    )}
                    // Shown as it will appear on this board (black ink reads as white on dark).
                    style={{ backgroundColor: inkFor(color, dark) }}
                  />
                ))}
              </div>
              {isText ? (
                <div className="flex items-center gap-0.5" role="group" aria-label="Text size">
                  {TEXT_SIZES.map((size) => (
                    <button
                      key={size.label}
                      type="button"
                      aria-pressed={fontSize === size.value}
                      title={`Text size ${size.label}`}
                      onClick={() => setFontSize(size.value)}
                      style={{ fontFamily: HANDWRITING_FONT }}
                      className={clsx(
                        "h-7 min-w-7 rounded-md px-1.5 text-sm transition-colors",
                        fontSize === size.value
                          ? dark
                            ? "bg-[#C4EE40]/25 text-white"
                            : "bg-[#C4EE40]/40 text-ink"
                          : dark
                            ? "text-white/60 hover:bg-white/[0.08]"
                            : "text-neutral-600 hover:bg-black/[0.05]",
                      )}
                    >
                      {size.label}
                    </button>
                  ))}
                </div>
              ) : (
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="w-20 accent-[#7A9C1F]"
                  aria-label="Stroke width"
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
