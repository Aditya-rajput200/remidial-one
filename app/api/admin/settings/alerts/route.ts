import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { getResendClient } from "@/lib/email/client";
import { SettingsStorageMissingError } from "@/lib/settings/appSettings";
import { getOwnerAlertSettings, saveOwnerAlertSettings } from "@/lib/notifications/ownerAlerts";
import {
  MAX_OWNER_ALERT_RECIPIENTS,
  OWNER_ALERT_EVENT_KEYS,
  type OwnerAlertEvent,
} from "@/lib/notifications/ownerAlertEvents";

// Owner alert emails (Admin → Settings). settings.manage is SUPER_ADMIN-only
// by default (lib/auth/permissions.ts); grant it per user to let an admin edit.

export async function GET() {
  try {
    await requirePermission("settings.manage");
    const settings = await getOwnerAlertSettings();
    return NextResponse.json({ ...settings, emailConfigured: getResendClient() !== null });
  } catch (error) {
    return errorResponse(error);
  }
}

const putSchema = z.object({
  recipients: z
    .array(z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")))
    .max(MAX_OWNER_ALERT_RECIPIENTS, `Up to ${MAX_OWNER_ALERT_RECIPIENTS} addresses`),
  events: z.record(z.string(), z.boolean()),
});

export async function PUT(request: Request) {
  try {
    const actor = await requirePermission("settings.manage");
    const body = putSchema.parse(await request.json());
    const events = Object.fromEntries(
      OWNER_ALERT_EVENT_KEYS.map((key) => [key, Boolean(body.events[key])]),
    ) as Record<OwnerAlertEvent, boolean>;
    const recipients = [...new Set(body.recipients)];

    const saved = await saveOwnerAlertSettings({ recipients, events }, actor.id);
    await recordAuditLog({
      actorId: actor.id,
      action: AUDIT_ACTIONS.SETTINGS_UPDATED,
      resourceType: "AppSetting",
      resourceId: "owner_alerts",
      metadata: { recipients: saved.recipients, events: saved.events },
    });
    return NextResponse.json({ ...saved, storageReady: true, saved: true, emailConfigured: getResendClient() !== null });
  } catch (error) {
    if (error instanceof SettingsStorageMissingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return errorResponse(error);
  }
}
