import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { getResendClient } from "@/lib/email/client";
import { ownerAlertEmail } from "@/lib/email/templates";
import { appUrl } from "@/lib/email/app-url";
import { sendToRecipients } from "@/lib/notifications/ownerAlerts";
import { MAX_OWNER_ALERT_RECIPIENTS } from "@/lib/notifications/ownerAlertEvents";

// Sends a test alert to the addresses currently in the form (saved or not),
// so the owner can check delivery before relying on it.
const schema = z.object({
  recipients: z
    .array(z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")))
    .min(1, "Add at least one email address")
    .max(MAX_OWNER_ALERT_RECIPIENTS),
});

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("settings.manage");
    const { recipients } = schema.parse(await request.json());
    if (!getResendClient()) {
      return NextResponse.json(
        { error: "Email sending isn't configured on the server (RESEND_API_KEY is not set)." },
        { status: 503 },
      );
    }
    const result = await sendToRecipients(
      [...new Set(recipients)],
      ownerAlertEmail({
        title: "Test alert from Remedial One",
        intro: `${actor.name} sent this test from Admin → Settings. New leads and other alerts you switched on will arrive like this.`,
        actionLabel: "Open admin panel",
        actionUrl: appUrl("/admin"),
      }),
    );
    if (!result.ok) {
      return NextResponse.json({ error: "The email provider rejected the test email. Check the server logs." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, sent: result.sent });
  } catch (error) {
    return errorResponse(error);
  }
}
