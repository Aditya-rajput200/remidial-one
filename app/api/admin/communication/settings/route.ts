import { NextRequest, NextResponse } from "next/server";
import { writeSetting } from "@/lib/settings/appSettings";
import { recordAuditLog } from "@/lib/audit/log";
import { commAccess, requireCommRead } from "@/lib/communication/access.server";
import { ForbiddenError } from "@/lib/auth/errors";
import { commErrorResponse } from "@/lib/communication/errors";
import { settingsSchema } from "@/lib/communication/validation";
import { COMMUNICATION_SETTINGS_KEY, getCommunicationSettings } from "@/lib/communication/settings.server";
import { getEmailProvider } from "@/lib/communication/provider/resend";
import { whatsappConfigured } from "@/lib/communication/whatsapp.server";

export async function GET() {
  try {
    await requireCommRead();
    return NextResponse.json({
      settings: await getCommunicationSettings(),
      status: {
        emailProvider: getEmailProvider().isConfigured(),
        webhookSecret: Boolean(process.env.RESEND_WEBHOOK_SECRET),
        cronSecret: Boolean(process.env.CRON_SECRET),
        unsubscribeSecret: Boolean(process.env.UNSUBSCRIBE_SECRET),
        whatsapp: whatsappConfigured(),
      },
    });
  } catch (error) {
    return commErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const access = await commAccess();
    if (!access.canAllCampaigns) throw new ForbiddenError("Missing permission: communication.campaigns");
    const settings = settingsSchema.parse(await request.json());
    await writeSetting(COMMUNICATION_SETTINGS_KEY, settings, access.user.id);
    await recordAuditLog({ actorId: access.user.id, action: "COMMUNICATION_SETTINGS_UPDATED", resourceType: "AppSetting", resourceId: COMMUNICATION_SETTINGS_KEY, metadata: { consentMode: settings.consentMode, sendRatePerSecond: settings.sendRatePerSecond } });
    return NextResponse.json({ settings: await getCommunicationSettings() });
  } catch (error) {
    return commErrorResponse(error);
  }
}
