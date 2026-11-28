import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { loadAccessibleBooking } from "@/lib/bookings/access";
import { decideJoin } from "@/lib/classes/joinAccess";
import { createParticipantToken, roomNameForBooking, type ModeratorMode } from "@/lib/video/livekit";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";

/**
 * Mints the LiveKit token for one class. Three gates, in order:
 *
 *  1. Identity + relationship — only the assigned student, the assigned
 *     teacher, or a `meetings.join_any` moderator (loadAccessibleBooking).
 *     A forwarded link is useless to anyone else: the link is just a page; the
 *     token is issued to the signed-in account or not at all.
 *  2. The class must be live — not cancelled, moved, or finished.
 *  3. The join window — from 15 minutes before the start to 30 minutes after
 *     the end (lib/classes/joinWindow.ts). The token's own lifetime is bound
 *     to the window's close, so it can't be saved and reused later.
 *
 * A moderator chooses how to enter: `{ "mode": "visible" }` (listed as
 * "Name (Moderator)", the default) or `{ "mode": "hidden" }` (an invisible
 * observer — see lib/video/livekit.ts). The class's own student and teacher
 * always join normally; the mode is ignored for them. Every moderator join,
 * with its mode, and every refusal is audited.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET || !process.env.NEXT_PUBLIC_LIVEKIT_URL) {
      return NextResponse.json(
        { error: "Video isn't configured yet. Set LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and NEXT_PUBLIC_LIVEKIT_URL." },
        { status: 503 },
      );
    }

    const user = await requireUser();
    const { id } = await params;
    const { booking, isModerator } = await loadAccessibleBooking(id, user);

    // Body is optional (the student/teacher room page sends none).
    const body = (await request.json().catch(() => ({}))) as { mode?: unknown };
    const moderatorMode: ModeratorMode | undefined = isModerator
      ? body.mode === "hidden"
        ? "hidden"
        : "visible"
      : undefined;

    const decision = decideJoin(booking);
    if (!decision.ok) {
      if (isModerator) {
        await recordAuditLog({
          actorId: user.id,
          action: AUDIT_ACTIONS.MEETING_JOIN_REFUSED,
          resourceType: "Booking",
          resourceId: booking.id,
          metadata: { reason: decision.code, mode: moderatorMode },
        });
      }
      return NextResponse.json(
        { error: decision.error, code: decision.code, opensAt: decision.opensAt, closesAt: decision.closesAt },
        { status: decision.status },
      );
    }

    const roomName = roomNameForBooking(booking.id);
    const token = await createParticipantToken({
      roomName,
      identity: user.id,
      name: user.name,
      moderatorMode,
      avatarUrl: user.avatarUrl,
      ttlSeconds: decision.ttlSeconds,
    });

    if (isModerator) {
      await recordAuditLog({
        actorId: user.id,
        // Literal kept from before Phase 8 so existing audit rows group with new ones.
        action: "MEETING_JOINED",
        resourceType: "Booking",
        resourceId: booking.id,
        metadata: {
          asModerator: true,
          mode: moderatorMode,
          visible: moderatorMode === "visible",
          tokenExpiresAt: decision.closesAt.toISOString(),
        },
      });
    }

    return NextResponse.json({
      token,
      serverUrl: process.env.NEXT_PUBLIC_LIVEKIT_URL,
      roomName,
      isModerator,
      moderatorMode: moderatorMode ?? null,
      closesAt: decision.closesAt.toISOString(),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
