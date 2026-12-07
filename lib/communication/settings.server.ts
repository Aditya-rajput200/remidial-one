import "server-only";
import { readSetting } from "@/lib/settings/appSettings";
import type { ConsentMode } from "@/lib/communication/recipients";

/**
 * Communication settings (AppSetting "communication"), edited at
 * /admin/communication → Settings. Env vars are the fallback, so a fresh
 * deployment works before anyone saves the form.
 */
export type CommunicationSettings = {
  companyName: string;
  companyAddress: string;
  supportEmail: string;
  supportNumber: string;
  defaultFromName: string;
  /** Must be on a domain verified with the email provider. */
  defaultFromEmail: string;
  defaultReplyTo: string;
  /** Provider requests per second (Resend's default team limit is 2/s). */
  sendRatePerSecond: number;
  maxAttempts: number;
  /**
   * SOFT_OPT_IN: existing leads/customers may get marketing mail unless they
   * opted out. EXPLICIT: only addresses with recorded marketing consent.
   */
  consentMode: ConsentMode;
};

export const COMMUNICATION_SETTINGS_KEY = "communication";

function parseFrom(value: string | undefined): { name: string; email: string } {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value ?? "");
  if (m) return { name: m[1].replace(/^"|"$/g, ""), email: m[2] };
  return { name: "", email: (value ?? "").trim() };
}

export function defaultCommunicationSettings(): CommunicationSettings {
  const from = parseFrom(process.env.EMAIL_FROM);
  return {
    companyName: "Remedial One",
    companyAddress: "",
    supportEmail: process.env.SUPPORT_EMAIL || from.email || "",
    supportNumber: process.env.SUPPORT_NUMBER || "",
    defaultFromName: from.name || "Remedial One",
    defaultFromEmail: from.email || "",
    defaultReplyTo: process.env.SUPPORT_EMAIL || "",
    sendRatePerSecond: Number(process.env.EMAIL_SEND_RATE_PER_SECOND) || 2,
    maxAttempts: 4,
    consentMode: "SOFT_OPT_IN",
  };
}

export async function getCommunicationSettings(): Promise<CommunicationSettings> {
  const defaults = defaultCommunicationSettings();
  const { value } = await readSetting<Partial<CommunicationSettings>>(COMMUNICATION_SETTINGS_KEY);
  if (!value) return defaults;
  const merged = { ...defaults };
  for (const [k, v] of Object.entries(value)) {
    if (v !== null && v !== undefined && v !== "") (merged as Record<string, unknown>)[k] = v;
  }
  merged.sendRatePerSecond = Math.max(0.2, Math.min(50, Number(merged.sendRatePerSecond) || 2));
  merged.maxAttempts = Math.max(1, Math.min(8, Number(merged.maxAttempts) || 4));
  if (merged.consentMode !== "EXPLICIT") merged.consentMode = "SOFT_OPT_IN";
  return merged;
}

/** Variables every contact shares. */
export function globalVariables(s: CommunicationSettings): Record<string, string> {
  return { company_name: s.companyName, support_email: s.supportEmail, support_number: s.supportNumber };
}
