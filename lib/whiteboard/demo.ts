import "server-only";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import type { WhiteboardPermissionLevel } from "@/lib/generated/prisma/enums";
import { mintWhiteboardTicket } from "@/lib/whiteboard/ticket";

/**
 * Whiteboards for teacher-onboarding demo classes (/demo-room). Same board,
 * same WS server and same client as real classes — only the owner differs
 * (Whiteboard.teacherDemoId instead of bookingId) and so does who's who:
 *
 *  - the applicant teacher is the board's "mentor" (full control, can
 *    present, lock, clear) — exactly what they'd have teaching a student;
 *  - the evaluator joins as a moderator with FULL_COLLABORATION, i.e. what an
 *    admin holding whiteboard.moderate_any gets in a real class, so they can
 *    write on the board the way a student would.
 *
 * Callers do their own identity + join-window checks first (signed link for
 * the applicant, staff session for the evaluator) — see lib/teacher/demo-room.ts.
 */

export type DemoBoardRole = "teacher" | "evaluator";

const boardInclude = { pages: { orderBy: { position: "asc" as const } } };

/** Lazily creates the demo's board (+ first page). Same P2002 race handling as lib/whiteboard/access.ts upsertWhiteboard. */
export async function upsertDemoWhiteboard(teacherDemoId: string, creatorUserId: string) {
  try {
    return await prisma.whiteboard.upsert({
      where: { teacherDemoId },
      update: {},
      create: {
        teacherDemoId,
        pages: { create: { name: "Page 1", position: 0, createdById: creatorUserId } },
      },
      include: boardInclude,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return prisma.whiteboard.findUniqueOrThrow({ where: { teacherDemoId }, include: boardInclude });
    }
    throw error;
  }
}

function roleClaims(role: DemoBoardRole): { isMentor: boolean; isModerator: boolean; permission: WhiteboardPermissionLevel } {
  return role === "teacher"
    ? { isMentor: true, isModerator: false, permission: "FULL_COLLABORATION" }
    : { isMentor: false, isModerator: true, permission: "FULL_COLLABORATION" };
}

export function whiteboardConfigured(): boolean {
  return Boolean(process.env.WHITEBOARD_WS_TICKET_SECRET && process.env.NEXT_PUBLIC_WHITEBOARD_WS_URL);
}

/** Same response shape as POST /api/bookings/[id]/whiteboard-ticket, so the shared client can't tell the difference. */
export async function demoWhiteboardTicketResponse(teacherDemoId: string, userId: string, role: DemoBoardRole) {
  if (!whiteboardConfigured()) {
    return NextResponse.json(
      { error: "The whiteboard isn't configured yet. Set WHITEBOARD_WS_TICKET_SECRET and NEXT_PUBLIC_WHITEBOARD_WS_URL." },
      { status: 503 },
    );
  }
  const whiteboard = await upsertDemoWhiteboard(teacherDemoId, userId);
  const claims = roleClaims(role);
  const ticket = await mintWhiteboardTicket({ userId, whiteboardId: whiteboard.id, ...claims });
  return NextResponse.json({
    ticket,
    wsUrl: process.env.NEXT_PUBLIC_WHITEBOARD_WS_URL,
    whiteboard: { id: whiteboard.id, isLocked: whiteboard.isLocked, defaultPermission: whiteboard.defaultPermission },
    pages: whiteboard.pages.map((page) => ({ id: page.id, name: page.name, position: page.position, background: page.background })),
    permission: claims.permission,
    isModerator: claims.isModerator,
  });
}

const ALLOWED_CONTENT_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9.\-_]/g, "-").slice(0, 100) || "upload.png";
}

/** Image / rendered-PDF-page upload for a demo board. Mirrors app/api/whiteboard-uploads (both demo roles may add images). */
export async function demoWhiteboardUpload(request: Request, teacherDemoId: string, userId: string) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "Image upload isn't configured yet. Set BLOB_READ_WRITE_TOKEN." }, { status: 503 });
  }
  const formData = await request.formData();
  const file = formData.get("file");
  const filenameField = formData.get("filename");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "Malformed upload request" }, { status: 400 });
  if (!ALLOWED_CONTENT_TYPES.has(file.type)) return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "File is too large (10MB max)" }, { status: 400 });

  const whiteboard = await upsertDemoWhiteboard(teacherDemoId, userId);
  const filename = sanitizeFilename(typeof filenameField === "string" ? filenameField : "upload.png");
  const blob = await put(`whiteboards/${whiteboard.id}/${filename}`, file, {
    access: "public",
    contentType: file.type,
    addRandomSuffix: true,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  return NextResponse.json({ url: blob.url });
}
