"use client";

import Konva from "konva";
import { HANDWRITING_FONT, TEXT_LINE_HEIGHT } from "../fonts";
import { getObjectBounds } from "../canvas/bounds";
import { arrowHeadSize } from "../canvas/arrowHead";
import type { WhiteboardObjectRecord } from "../state/undoRedoStack";

/**
 * Re-draws saved whiteboard pages off-screen (no live socket, no React) and
 * returns one JPEG per non-empty page — used after class to build the notes
 * PDF. Mirrors the shapes ObjectLayer's renderers draw during class.
 */

export type ExportedPage = {
  id: string;
  name: string;
  objects: Array<Omit<WhiteboardObjectRecord, "createdById"> & { createdById?: string }>;
};

const PADDING = 40;
const MAX_WIDTH = 1400; // px — readable for the AI and crisp on an A4 page
const MAX_HEIGHT = 2000;
const MAX_UPSCALE = 2;

export async function renderBoardPages(pages: ExportedPage[]): Promise<string[]> {
  await loadHandwritingFont();
  const images: string[] = [];
  for (const page of pages) {
    if (page.objects.length === 0) continue;
    const image = await renderPage(page);
    if (image) images.push(image);
  }
  return images;
}

async function renderPage(page: ExportedPage): Promise<string | null> {
  const objects = [...page.objects].sort((a, b) => a.zIndex - b.zIndex) as WhiteboardObjectRecord[];

  // Content bounds across every object.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const object of objects) {
    const b = object.type === "TEXT" ? textBounds(object) : getObjectBounds(object);
    const pad = ((object.data.strokeWidth as number) ?? 0) / 2;
    minX = Math.min(minX, b.x - pad);
    minY = Math.min(minY, b.y - pad);
    maxX = Math.max(maxX, b.x + b.width + pad);
    maxY = Math.max(maxY, b.y + b.height + pad);
  }
  if (!Number.isFinite(minX)) return null;

  const worldW = Math.max(maxX - minX, 1) + PADDING * 2;
  const worldH = Math.max(maxY - minY, 1) + PADDING * 2;
  const scale = Math.min(MAX_WIDTH / worldW, MAX_HEIGHT / worldH, MAX_UPSCALE);
  const width = Math.ceil(worldW * scale);
  const height = Math.ceil(worldH * scale);

  const container = document.createElement("div");
  container.style.cssText = "position:fixed;left:-100000px;top:0;";
  document.body.appendChild(container);
  const stage = new Konva.Stage({ container, width, height });

  try {
    const layer = new Konva.Layer();
    stage.add(layer);
    layer.add(new Konva.Rect({ x: 0, y: 0, width, height, fill: "#ffffff" }));
    const content = new Konva.Group({
      x: (PADDING - minX) * scale,
      y: (PADDING - minY) * scale,
      scaleX: scale,
      scaleY: scale,
    });
    layer.add(content);

    for (const object of objects) {
      const node = await toNode(object);
      if (node) content.add(node);
    }
    layer.draw();

    try {
      return stage.toDataURL({ mimeType: "image/jpeg", quality: 0.88, pixelRatio: 1 });
    } catch {
      // A cross-origin image tainted the canvas — redraw without images.
      content.find("Image").forEach((node) => node.destroy());
      layer.draw();
      return stage.toDataURL({ mimeType: "image/jpeg", quality: 0.88, pixelRatio: 1 });
    }
  } finally {
    stage.destroy();
    container.remove();
  }
}

async function toNode(object: WhiteboardObjectRecord): Promise<Konva.Shape | null> {
  const stroke = (object.data.stroke as string) ?? "#111111";
  switch (object.type) {
    case "PATH":
      return new Konva.Line({
        x: object.x,
        y: object.y,
        points: (object.data.points as number[]) ?? [],
        stroke,
        strokeWidth: (object.data.strokeWidth as number) ?? 4,
        opacity: (object.data.opacity as number) ?? 1,
        tension: (object.data.tension as number) ?? 0,
        lineCap: "round",
        lineJoin: "round",
        globalCompositeOperation: (object.data.composite as GlobalCompositeOperation | undefined) ?? "source-over",
      });
    case "LINE":
      return new Konva.Line({
        x: object.x,
        y: object.y,
        points: (object.data.points as number[]) ?? [0, 0, 0, 0],
        stroke,
        strokeWidth: (object.data.strokeWidth as number) ?? 3,
        lineCap: "round",
      });
    case "ARROW": {
      const strokeWidth = (object.data.strokeWidth as number) ?? 3;
      const head = arrowHeadSize(strokeWidth);
      return new Konva.Arrow({
        x: object.x,
        y: object.y,
        points: (object.data.points as number[]) ?? [0, 0, 0, 0],
        stroke,
        fill: stroke,
        strokeWidth,
        pointerLength: head,
        pointerWidth: head,
        lineCap: "round",
        lineJoin: "round",
      });
    }
    case "RECTANGLE":
      return new Konva.Rect({
        x: object.x,
        y: object.y,
        width: object.width ?? 0,
        height: object.height ?? 0,
        rotation: object.rotation,
        stroke,
        strokeWidth: (object.data.strokeWidth as number) ?? 3,
        fill: object.data.fill as string | undefined,
      });
    case "TEXT":
      return new Konva.Text({
        x: object.x,
        y: object.y,
        rotation: object.rotation,
        text: (object.data.text as string) ?? "",
        fontSize: (object.data.fontSize as number) ?? 28,
        fontFamily: HANDWRITING_FONT,
        lineHeight: TEXT_LINE_HEIGHT,
        fill: (object.data.fill as string) ?? "#111111",
      });
    case "IMAGE": {
      const src = object.data.src as string | undefined;
      const image = src ? await loadImage(src) : null;
      if (!image) return null;
      return new Konva.Image({
        image,
        x: object.x,
        y: object.y,
        width: object.width ?? image.width,
        height: object.height ?? image.height,
        rotation: object.rotation,
      });
    }
    default:
      return null; // types the live board doesn't draw yet
  }
}

function textBounds(object: WhiteboardObjectRecord) {
  if (object.width != null && object.height != null) return getObjectBounds(object);
  const node = new Konva.Text({
    text: (object.data.text as string) || " ",
    fontSize: (object.data.fontSize as number) ?? 28,
    fontFamily: HANDWRITING_FONT,
    lineHeight: TEXT_LINE_HEIGHT,
  });
  const bounds = { x: object.x, y: object.y, width: node.width(), height: node.height() };
  node.destroy();
  return bounds;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous"; // keep the canvas exportable (Blob URLs send CORS headers)
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadHandwritingFont() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    document.fonts.load(`400 28px ${HANDWRITING_FONT}`),
    document.fonts.load(`400 28px ${HANDWRITING_FONT}`, "अ"),
  ]).catch(() => undefined);
}
