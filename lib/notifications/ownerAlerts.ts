import "server-only";
import { readSetting, writeSetting } from "@/lib/settings/appSettings";
import { sendEmail } from "@/lib/email/send";
import { SITE_EMAIL } from "@/lib/seo";
import {
  defaultOwnerAlertEvents,
  OWNER_ALERT_EVENT_KEYS,
  type OwnerAlertEvent,
  type OwnerAlertSettings,
} from "@/lib/notifications/ownerAlertEvents";

/**
 * Owner alert emails: "a new lead / teacher lead / application / sign-up /
 * payment just came in". Recipients and which events are on are set by the
 * owner in /admin/settings (AppSetting key "owner_alerts").
 *
 * Until the owner saves anything, alerts go to SITE_EMAIL with the default
 * event set. That is the address the intake routes emailed before this
 * setting existed, so nothing goes quiet on deploy.
 */

const SETTING_KEY = "owner_alerts";
const CACHE_MS = 30_000;

let cache: { at: number; settings: OwnerAlertSettings } | null = null;

function normalize(raw: Partial<OwnerAlertSettings> | null): OwnerAlertSettings {
  const events = defaultOwnerAlertEvents();
  for (const key of OWNER_ALERT_EVENT_KEYS) {
    const v = raw?.events?.[key];
    if (typeof v === "boolean") events[key] = v;
  }
  const recipients = Array.isArray(raw?.recipients)
    ? raw.recipients.filter((r): r is string => typeof r === "string" && r.includes("@"))
    : [SITE_EMAIL];
  return { recipients, events };
}

export async function getOwnerAlertSettings(): Promise<OwnerAlertSettings & { storageReady: boolean; saved: boolean }> {
  const read = await readSetting<Partial<OwnerAlertSettings>>(SETTING_KEY);
  const settings = normalize(read.value);
  cache = { at: Date.now(), settings };
  return { ...settings, storageReady: read.storageReady, saved: read.value !== null };
}

export async function saveOwnerAlertSettings(settings: OwnerAlertSettings, actorId: string): Promise<OwnerAlertSettings> {
  const clean = normalize(settings);
  await writeSetting(SETTING_KEY, clean, actorId);
  cache = { at: Date.now(), settings: clean };
  return clean;
}

async function currentSettings(): Promise<OwnerAlertSettings> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.settings;
  return getOwnerAlertSettings();
}

export type OwnerAlertResult = { ok: boolean; sent: number; skipped?: "disabled" | "no_recipients" };

/**
 * Emails an alert to every configured owner recipient if `event` is switched
 * on. Never throws (same contract as sendEmail), so an alert can't fail the
 * request that triggered it. `ok` is true when at least one email went out.
 */
export async function sendOwnerAlert(
  event: OwnerAlertEvent,
  template: { subject: string; html: string },
): Promise<OwnerAlertResult> {
  try {
    const settings = await currentSettings();
    if (!settings.events[event]) return { ok: false, sent: 0, skipped: "disabled" };
    if (settings.recipients.length === 0) return { ok: false, sent: 0, skipped: "no_recipients" };
    return await sendToRecipients(settings.recipients, template);
  } catch (error) {
    console.error(`[owner-alerts] ${event} alert failed`, error);
    return { ok: false, sent: 0 };
  }
}

/** One email per recipient, so owners don't see each other's addresses. */
export async function sendToRecipients(recipients: string[], template: { subject: string; html: string }): Promise<OwnerAlertResult> {
  const results = await Promise.all(recipients.map((to) => sendEmail({ to, subject: template.subject, html: template.html })));
  const sent = results.filter((r) => r.ok).length;
  return { ok: sent > 0, sent };
}
