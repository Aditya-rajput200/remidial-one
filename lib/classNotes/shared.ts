import "server-only";
import { prisma } from "@/lib/db/prisma";

/**
 * The shared class-notes PDF is stored as an ordinary booking Note (so the
 * student finds it under Resources next to other shared files). This title
 * prefix is how it's told apart from mentor-uploaded notes — re-sharing
 * replaces the one carrying it.
 */
export const CLASS_NOTES_PDF_TITLE_PREFIX = "Class notes —";

export async function findSharedClassNotesPdf(bookingId: string) {
  return prisma.note.findFirst({
    where: { bookingId, title: { startsWith: CLASS_NOTES_PDF_TITLE_PREFIX } },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, fileUrl: true, fileName: true, createdAt: true },
  });
}
