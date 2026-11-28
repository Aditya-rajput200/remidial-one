import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import { inlineLeadSchema } from "@/lib/validation/leads";
import { errorResponse } from "@/lib/api/respond";
import { forwardLeadToCrm } from "@/lib/integrations/crmWebhook";
import { sendEmail } from "@/lib/email/send";
import { inlineLeadNotificationEmail } from "@/lib/email/templates";
import { toCrmAttribution, describeAttribution } from "@/lib/leads/attribution";
import { SITE_EMAIL } from "@/lib/seo";

// Public endpoint behind the inline lead form on tuition / remedial / exam /
// city pages (components/leads/InlineLeadForm). Unauthenticated by design, so
// rate-limited by IP like the other public forms.
//
// System of record is the CRM (Crm/my-app), which already stores phone-only
// leads with UTM + landing-page attribution. The internal email is sent every
// time as a durable backup. Only when NEITHER reached anyone do we return an
// error, so a visitor is never told "received" for a lead that was lost.
export async function POST(request: NextRequest) {
  try {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!checkRateLimit(`inline-lead:${ip}`, 6, 60 * 60 * 1000)) {
      throw new RateLimitedError();
    }

    const body = inlineLeadSchema.parse(await request.json());

    if (body.website) {
      return NextResponse.json({ ok: true }, { status: 201 });
    }

    const family = body.pageFamily ?? "unknown";
    const crm = await forwardLeadToCrm({
      formName: `inline-lead:${family}`,
      studentName: body.studentName,
      phone: body.whatsapp,
      whatsapp: body.whatsapp,
      className: body.classLevel,
      board: body.board,
      subjectsInterested: [body.subject],
      learningRequirements: [body.need, `Inline form (${family}): ${describeAttribution(body.attribution)}`]
        .filter(Boolean)
        .join(" — "),
      ...toCrmAttribution(body.attribution, "website-inline"),
      submittedAt: new Date().toISOString(),
    });

    const notification = inlineLeadNotificationEmail({
      studentName: body.studentName,
      whatsapp: body.whatsapp,
      classLevel: body.classLevel,
      subject: body.subject,
      board: body.board,
      need: body.need,
      pageFamily: family,
      attributionSummary: describeAttribution(body.attribution),
      crmForwarded: crm.ok,
    });
    const email = await sendEmail({ to: SITE_EMAIL, subject: notification.subject, html: notification.html });

    if (!crm.ok && !email.ok) {
      console.error("[inline-lead] Lead could not be delivered to CRM or email", { family, crm: crm.reason, email: email.reason });
      return NextResponse.json(
        { error: "We couldn't save your request just now. Please message us on WhatsApp instead." },
        { status: 502 },
      );
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
