import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { loadAccessibleWhiteboard } from "@/lib/whiteboard/access";
import { mintWhiteboardTicket } from "@/lib/whiteboard/ticket";
import { decideJoin } from "@/lib/classes/joinAccess";

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!process.env.WHITEBOARD_WS_TICKET_SECRET || !process.env.NEXT_PUBLIC_WHITEBOARD_WS_URL) {
      return NextResponse.json(
        {
          error:
            "The whiteboard isn't configured yet. Set WHITEBOARD_WS_TICKET_SECRET and NEXT_PUBLIC_WHITEBOARD_WS_URL.",
        },
        { status: 503 },
      );
    }

    const user = await requireUser();
    const { id } = await params;
    const { booking, whiteboard, isModerator, isMentor, permission } = await loadAccessibleWhiteboard(id, user);

    // Same gate as the video token: the board belongs to the live class, so
    // it opens and closes with the class's join window.
    const decision = decideJoin(booking);
    if (!decision.ok) {
      return NextResponse.json(
        { error: decision.error, code: decision.code, opensAt: decision.opensAt },
        { status: decision.status },
      );
    }

    const ticket = await mintWhiteboardTicket({
      userId: user.id,
      whiteboardId: whiteboard.id,
      isModerator,
      isMentor,
      permission,
    });

    return NextResponse.json({
      ticket,
      wsUrl: process.env.NEXT_PUBLIC_WHITEBOARD_WS_URL,
      whiteboard: {
        id: whiteboard.id,
        isLocked: whiteboard.isLocked,
        defaultPermission: whiteboard.defaultPermission,
      },
      pages: whiteboard.pages.map((page) => ({
        id: page.id,
        name: page.name,
        position: page.position,
        background: page.background,
      })),
      permission,
      isModerator,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
