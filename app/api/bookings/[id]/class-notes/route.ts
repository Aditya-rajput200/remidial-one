import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { put } from "@vercel/blob";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/lib/auth/rbac";
import { ForbiddenError } from "@/lib/auth/errors";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { loadAccessibleBooking } from "@/lib/bookings/access";
import { generateClassNotes } from "@/lib/ai/nvidia";
import { classNoteInclude, toClassNoteDto } from "@/lib/classNotes/dto";
import { buildClassNotesPdf } from "@/lib/classNotes/pdf";
import { CLASS_NOTES_PDF_TITLE_PREFIX, findSharedClassNotesPdf } from "@/lib/classNotes/shared";
import { createNotification } from "@/lib/notifications/create";
import { sendEmail } from "@/lib/email/send";
import { PLATFORM_TIMEZONE } from "@/lib/time/platform";
import { noteSharedEmail } from "@/lib/email/templates";

// AI calls run one per whiteboard page (in parallel) — give them room.
export const maxDuration = 60;

// Base64 inflates size ~1.37x — this caps the encoded string around an 8MB
// source image, matching the cap validateNoteFile uses for uploaded files.
const MAX_DATA_URL_LENGTH = 11_000_000;
const MAX_PAGES = 8;

const imageDataUrl = z
  .string()
  .regex(/^data:image\/(png|jpeg);base64,/, "Expected a PNG or JPEG data URL")
  .max(MAX_DATA_URL_LENGTH, "Snapshot image is too large");

const postSchema = z
  .object({
    /** Live-class path: one snapshot of the page on screen. */
    imageDataUrl: imageDataUrl.optional(),
    /** After-class path: every whiteboard page, in order. */
    pageImages: z.array(imageDataUrl).max(MAX_PAGES).optional(),
    /** Also build the PDF and share it with the student. */
    share: z.boolean().optional(),
  })
  .refine((body) => body.imageDataUrl || (body.pageImages && body.pageImages.length > 0), {
    message: "Nothing to make notes from — the whiteboard is empty.",
  });

/** Fetches the one AI class note for a booking (if generated) and its shared PDF (if any). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await loadAccessibleBooking(id, user);

    const [classNote, sharedPdf] = await Promise.all([
      prisma.classNote.findUnique({ where: { bookingId: id }, include: classNoteInclude }),
      findSharedClassNotesPdf(id),
    ]);

    return NextResponse.json({
      classNote: classNote ? toClassNoteDto(classNote) : null,
      sharedPdf,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Mentor-only: turns whiteboard snapshot(s) into AI class notes for this
 * booking and upserts them (regenerating replaces, it isn't versioned).
 *
 * With `share: true` it also typesets the notes + every board page into a
 * PDF, stores it as this class's Note (replacing a previously shared notes
 * PDF), and tells the student — in-app notification + email. The student
 * downloads it from Resources like any other shared note.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const { booking } = await loadAccessibleBooking(id, user);
    if (booking.mentor.userId !== user.id) {
      throw new ForbiddenError("Only the assigned mentor can generate class notes for this session");
    }

    const body = postSchema.parse(await request.json());
    const images = body.pageImages?.length ? body.pageImages : [body.imageDataUrl as string];

    if (body.share && !process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json({ error: "File sharing isn't configured yet. Set BLOB_READ_WRITE_TOKEN." }, { status: 503 });
    }

    const fullBooking = await prisma.booking.findUniqueOrThrow({
      where: { id },
      select: {
        scheduledAt: true,
        subject: { select: { name: true } },
        mentor: { select: { user: { select: { name: true } } } },
        student: { select: { user: { select: { id: true, name: true, email: true } } } },
      },
    });

    let snapshotImageUrl: string | null = null;
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const first = decodeDataUrl(images[0]);
      const blob = await put(`class-notes/${id}/snapshot.${first.ext}`, first.buffer, {
        access: "public",
        contentType: first.contentType,
        addRandomSuffix: true,
        token: process.env.BLOB_READ_WRITE_TOKEN,
      });
      snapshotImageUrl = blob.url;
    }

    // The vision model reads one image per request, so each board page gets
    // its own call; multi-page boards are stitched back together by page.
    const results = await Promise.all(
      images.map((image) =>
        generateClassNotes({
          imageDataUrl: image,
          subjectName: fullBooking.subject.name,
          mentorName: fullBooking.mentor.user.name,
          studentName: fullBooking.student.user.name,
          scheduledAt: fullBooking.scheduledAt.toISOString(),
        }),
      ),
    );

    const failed = results.find((result) => !result.ok);
    if (failed && !failed.ok) {
      const message =
        failed.reason === "not_configured"
          ? "AI class notes aren't configured yet. Set NVIDIA_API_KEY."
          : "Could not generate class notes right now. Please try again.";
      return NextResponse.json({ error: message }, { status: failed.reason === "not_configured" ? 503 : 502 });
    }

    const okResults = results.filter((result): result is Extract<typeof result, { ok: true }> => result.ok);
    const content =
      okResults.length === 1
        ? okResults[0].content
        : okResults.map((result, index) => `## Board page ${index + 1}\n\n${result.content}`).join("\n\n");
    const model = okResults[0].model;

    const classNote = await prisma.classNote.upsert({
      where: { bookingId: id },
      create: { bookingId: id, generatedById: user.id, content, snapshotImageUrl, model },
      update: { generatedById: user.id, content, snapshotImageUrl, model },
      include: classNoteInclude,
    });

    await recordAuditLog({
      actorId: user.id,
      action: "CLASS_NOTES_GENERATED",
      resourceType: "ClassNote",
      resourceId: classNote.id,
      metadata: { bookingId: id, pages: images.length, shared: Boolean(body.share) },
    });

    let sharedPdf: Awaited<ReturnType<typeof findSharedClassNotesPdf>> = null;
    if (body.share) {
      const pdfBytes = await buildClassNotesPdf({
        subjectName: fullBooking.subject.name,
        mentorName: fullBooking.mentor.user.name,
        studentName: fullBooking.student.user.name,
        scheduledAt: fullBooking.scheduledAt,
        timezone: PLATFORM_TIMEZONE,
        content,
        boardImages: images,
      });

      const dateSlug = fullBooking.scheduledAt.toISOString().slice(0, 10);
      const fileName = `${slug(fullBooking.subject.name)}-class-notes-${dateSlug}.pdf`;
      const blob = await put(`notes/${id}/${fileName}`, Buffer.from(pdfBytes), {
        access: "public",
        contentType: "application/pdf",
        addRandomSuffix: true,
        token: process.env.BLOB_READ_WRITE_TOKEN,
      });

      const dateLabel = fullBooking.scheduledAt.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: PLATFORM_TIMEZONE,
      });
      const title = `${CLASS_NOTES_PDF_TITLE_PREFIX} ${fullBooking.subject.name} (${dateLabel})`;

      // One notes PDF per class: re-sharing replaces the previous one.
      const note = await prisma.$transaction(async (tx) => {
        await tx.note.deleteMany({ where: { bookingId: id, title: { startsWith: CLASS_NOTES_PDF_TITLE_PREFIX } } });
        return tx.note.create({
          data: {
            bookingId: id,
            uploadedById: user.id,
            title,
            fileUrl: blob.url,
            fileName,
            fileSize: pdfBytes.byteLength,
            mimeType: "application/pdf",
          },
        });
      });

      await recordAuditLog({
        actorId: user.id,
        action: "NOTE_UPLOADED",
        resourceType: "Note",
        resourceId: note.id,
        metadata: { bookingId: id, source: "class-notes-pdf" },
      });

      await createNotification({
        userId: fullBooking.student.user.id,
        type: "NEW_NOTE",
        title: `Class notes ready: ${fullBooking.subject.name}`,
        body: `${fullBooking.mentor.user.name} shared the notes from your ${dateLabel} class as a PDF.`,
        linkUrl: "/student/resources",
      });
      const email = noteSharedEmail({
        studentName: fullBooking.student.user.name,
        mentorName: fullBooking.mentor.user.name,
        subjectName: fullBooking.subject.name,
        noteTitle: title,
        downloadUrl: note.fileUrl,
      });
      await sendEmail({ to: fullBooking.student.user.email, subject: email.subject, html: email.html });

      sharedPdf = { id: note.id, title: note.title, fileUrl: note.fileUrl, fileName: note.fileName, createdAt: note.createdAt };
    }

    return NextResponse.json({ classNote: toClassNoteDto(classNote), sharedPdf }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

function decodeDataUrl(dataUrl: string): { buffer: Buffer; contentType: string; ext: string } {
  const isPng = dataUrl.startsWith("data:image/png");
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return {
    buffer: Buffer.from(base64, "base64"),
    contentType: isPng ? "image/png" : "image/jpeg",
    ext: isPng ? "png" : "jpg",
  };
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "class";
}
