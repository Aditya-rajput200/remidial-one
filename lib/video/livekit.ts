import "server-only";
import { AccessToken, RoomServiceClient } from "livekit-server-sdk";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. See .env.example.`);
  return value;
}

export function roomNameForBooking(bookingId: string): string {
  return `booking-${bookingId}`;
}

/**
 * How an admin with `meetings.join_any` enters a class, chosen per join:
 *  - `visible`: appears in the participant list as "Name (Moderator)" and may
 *    switch on camera and mic (joins muted).
 *  - `hidden`: LiveKit's hidden participant — not listed, no join chime for
 *    the others, and no publishing of any kind, so nothing can reveal them.
 *
 * Hidden observation was removed on 2026-11-27 under the original brief and
 * restored on 2026-11-28 at the user's explicit request. Every moderator
 * join is audited with its mode (app/api/bookings/[id]/video-token).
 */
export type ModeratorMode = "visible" | "hidden";

type ParticipantGrant = {
  roomName: string;
  identity: string;
  name: string;
  /** Set only for an admin joining via meetings.join_any; absent for the class's own student and teacher. */
  moderatorMode?: ModeratorMode;
  /** Surfaced client-side via Participant.metadata — LiveKit has no native
   * avatar concept, so this is how the video tile knows what to show when
   * a participant's camera is off (see components/session/VideoStage.tsx). */
  avatarUrl?: string | null;
  /**
   * How long the token is good for. Bound to the class's join window by the
   * caller (app/api/bookings/[id]/video-token), so a token can't outlive the
   * slot it was minted for — a forwarded or saved token stops working when the
   * window closes.
   */
  ttlSeconds: number;
};

export async function createParticipantToken({
  roomName,
  identity,
  name,
  moderatorMode,
  avatarUrl,
  ttlSeconds,
}: ParticipantGrant): Promise<string> {
  const apiKey = requireEnv("LIVEKIT_API_KEY");
  const apiSecret = requireEnv("LIVEKIT_API_SECRET");

  const isModerator = Boolean(moderatorMode);
  const isHidden = moderatorMode === "hidden";

  const token = new AccessToken(apiKey, apiSecret, {
    identity,
    // A visible moderator is always labelled as one on their tile.
    name: moderatorMode === "visible" ? `${name} (Moderator)` : name,
    ttl: Math.max(60, Math.floor(ttlSeconds)),
    metadata: JSON.stringify({ ...(avatarUrl ? { avatarUrl } : {}), role: isModerator ? "moderator" : "participant" }),
  });

  token.addGrant({
    roomJoin: true,
    room: roomName,
    roomAdmin: isModerator,
    canSubscribe: true,
    // A hidden observer publishes nothing — no camera, mic or data messages —
    // because any of those would surface them to the other two.
    canPublish: !isHidden,
    canPublishData: !isHidden,
    hidden: isHidden,
  });

  return token.toJwt();
}

let roomServiceClient: RoomServiceClient | undefined;

export function getRoomServiceClient(): RoomServiceClient {
  if (!roomServiceClient) {
    // RoomServiceClient wants an https:// host; NEXT_PUBLIC_LIVEKIT_URL is
    // the wss:// URL the browser client connects to — same LiveKit project,
    // just a different scheme for server-to-server REST calls.
    const host = requireEnv("NEXT_PUBLIC_LIVEKIT_URL").replace(/^wss:/, "https:").replace(/^ws:/, "http:");
    roomServiceClient = new RoomServiceClient(host, requireEnv("LIVEKIT_API_KEY"), requireEnv("LIVEKIT_API_SECRET"));
  }
  return roomServiceClient;
}
