import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { loadAccessibleBooking } from "@/lib/bookings/access";

/**
 * Read-only dump of a class's whiteboard (every page + its live objects) so
 * it can be re-drawn after the class — e.g. to build the class-notes PDF.
 * Unlike whiteboard-ticket this isn't gated on the join window, and it never
 * creates a board: a class with no whiteboard just returns no pages.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await loadAccessibleBooking(id, user);

    const whiteboard = await prisma.whiteboard.findUnique({
      where: { bookingId: id },
      select: {
        pages: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            name: true,
            position: true,
            objects: {
              where: { isDeleted: false },
              orderBy: { zIndex: "asc" },
              select: { id: true, type: true, x: true, y: true, width: true, height: true, rotation: true, zIndex: true, data: true },
            },
          },
        },
      },
    });

    return NextResponse.json({ pages: whiteboard?.pages ?? [] });
  } catch (error) {
    return errorResponse(error);
  }
}
