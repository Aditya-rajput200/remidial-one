import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit/log";
import { commAccess } from "@/lib/communication/access.server";
import { ForbiddenError } from "@/lib/auth/errors";
import { commErrorResponse } from "@/lib/communication/errors";
import { emailContentSchema, audienceEnum } from "@/lib/communication/validation";
import { sendTestEmail } from "@/lib/communication/campaigns.server";
import { loadAudienceContacts } from "@/lib/communication/audience.server";
import { exampleValues } from "@/lib/communication/variables";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";

const schema = z.object({
  content: emailContentSchema,
  to: z.string().trim().email(),
  purpose: z.enum(["MARKETING", "SERVICE"]).default("MARKETING"),
  fromName: z.string().max(100).nullable().optional(),
  fromEmail: z.string().email().nullable().optional().or(z.literal("")),
  /** Personalise with a real contact instead of example values. */
  contact: z.object({ audience: audienceEnum, entityId: z.string().max(80) }).nullable().optional(),
});

/** Sends one rendered test email to an address the admin types in. */
export async function POST(request: NextRequest) {
  try {
    const access = await commAccess();
    if (!access.canTemplates && !access.canLeadCampaigns) throw new ForbiddenError("Missing permission: communication.templates");
    if (!checkRateLimit(`comm-test:${access.user.id}`, 20, 3_600_000)) throw new RateLimitedError("Too many test emails — try again in an hour.");
    const body = schema.parse(await request.json());
    let values: Record<string, string | null> = exampleValues();
    if (body.contact) {
      const [contact] = await loadAudienceContacts(body.contact.audience, { entityIds: [body.contact.entityId] });
      if (contact) values = { ...values, ...Object.fromEntries(Object.entries(contact.vars).map(([k, v]) => [k, v ?? null])) };
    }
    const res = await sendTestEmail({ content: body.content, to: body.to, purpose: body.purpose, fromName: body.fromName, fromEmail: body.fromEmail || null, values });
    await recordAuditLog({ actorId: access.user.id, action: "EMAIL_TEST_SENT", resourceType: "EmailTemplate", metadata: { to: body.to, subject: body.content.subject } });
    return NextResponse.json({ ok: true, ...res });
  } catch (error) {
    return commErrorResponse(error);
  }
}
