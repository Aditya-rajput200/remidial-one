import "server-only";
import { joinWindow } from "@/lib/classes/joinWindow";

/**
 * The server-side gate on entering a class room, shared by the video-token
 * and whiteboard-ticket routes so they refuse for exactly the same reasons.
 *
 * Identity and relationship are checked before this runs (loadAccessibleBooking
 * — only the assigned student, the assigned teacher, or a `meetings.join_any`
 * moderator gets this far). This adds the two time-based rules from the brief:
 * the class must still be live (not cancelled, moved or finished), and it must
 * be inside its join window.
 */

export type JoinDecision =
  | { ok: true; ttlSeconds: number; opensAt: Date; closesAt: Date }
  | {
      ok: false;
      status: number;
      code: "CLASS_NOT_ACTIVE" | "JOIN_LOCKED" | "JOIN_CLOSED";
      error: string;
      opensAt?: string;
      closesAt?: string;
    };

const STATUS_MESSAGES: Record<string, string> = {
  CANCELLED: "This class was cancelled.",
  RESCHEDULED: "This class was moved to a new time — use the new class from your dashboard.",
  COMPLETED: "This class has finished.",
  NO_SHOW: "This class has finished.",
};

export function decideJoin(
  booking: { status: string; scheduledAt: Date; durationMinutes: number },
  now: Date = new Date(),
): JoinDecision {
  if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") {
    return {
      ok: false,
      status: 403,
      code: "CLASS_NOT_ACTIVE",
      error: STATUS_MESSAGES[booking.status] ?? "This class isn't open.",
    };
  }

  const { opensAt, closesAt } = joinWindow(booking.scheduledAt, booking.durationMinutes);

  if (now < opensAt) {
    return {
      ok: false,
      status: 403,
      code: "JOIN_LOCKED",
      error: "The room opens 15 minutes before the class starts.",
      opensAt: opensAt.toISOString(),
      closesAt: closesAt.toISOString(),
    };
  }
  if (now > closesAt) {
    return {
      ok: false,
      status: 403,
      code: "JOIN_CLOSED",
      error: "This class's room has closed.",
      opensAt: opensAt.toISOString(),
      closesAt: closesAt.toISOString(),
    };
  }

  return {
    ok: true,
    ttlSeconds: (closesAt.getTime() - now.getTime()) / 1000,
    opensAt,
    closesAt,
  };
}
