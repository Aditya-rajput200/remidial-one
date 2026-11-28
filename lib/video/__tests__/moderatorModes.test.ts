import { beforeAll, describe, expect, it } from "vitest";
import { createParticipantToken } from "@/lib/video/livekit";

// Decodes the JWT payload without verifying — we're checking what we minted,
// not authenticating it.
function claims(jwt: string) {
  const payload = jwt.split(".")[1];
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
    name: string;
    exp: number;
    nbf?: number;
    video: { room: string; roomAdmin?: boolean; canPublish?: boolean; canPublishData?: boolean; hidden?: boolean };
  };
}

describe("LiveKit tokens per moderator mode", () => {
  beforeAll(() => {
    process.env.LIVEKIT_API_KEY = "test-key";
    process.env.LIVEKIT_API_SECRET = "test-secret-that-is-long-enough-for-hs256";
  });

  const base = { roomName: "booking-1", identity: "u1", name: "Asha", ttlSeconds: 3600 };

  it("an invisible observer is hidden and can publish nothing", async () => {
    const c = claims(await createParticipantToken({ ...base, moderatorMode: "hidden" }));
    expect(c.video).toMatchObject({ hidden: true, canPublish: false, canPublishData: false, roomAdmin: true });
    expect(c.name).toBe("Asha");
  });

  it("a visible moderator is listed, labelled, and may switch on camera and mic", async () => {
    const c = claims(await createParticipantToken({ ...base, moderatorMode: "visible" }));
    expect(c.video).toMatchObject({ hidden: false, canPublish: true, canPublishData: true, roomAdmin: true });
    expect(c.name).toBe("Asha (Moderator)");
  });

  it("the class's own student or teacher is an ordinary participant", async () => {
    const c = claims(await createParticipantToken(base));
    expect(c.video).toMatchObject({ hidden: false, canPublish: true, roomAdmin: false });
    expect(c.name).toBe("Asha");
  });

  it("binds the token lifetime to the join window it was minted for", async () => {
    const c = claims(await createParticipantToken({ ...base, ttlSeconds: 1800 }));
    const now = Math.floor(Date.now() / 1000);
    expect(c.exp - now).toBeGreaterThan(1790);
    expect(c.exp - now).toBeLessThanOrEqual(1800);
  });
});
