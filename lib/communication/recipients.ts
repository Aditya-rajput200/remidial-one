/**
 * Pure recipient screening: who in an audience may actually be emailed, and
 * why each excluded contact was skipped. Used by the campaign review step and
 * by launch, so the counts the admin confirms are the counts that send.
 */
import type { ContactType } from "@/lib/communication/constants";
import { extractVariables, type VariableValues } from "@/lib/communication/variables";

export type ExclusionReason =
  | "NO_EMAIL"
  | "INVALID_EMAIL"
  | "UNSUBSCRIBED"
  | "SUPPRESSED"
  | "NO_CONSENT"
  | "DUPLICATE"
  | "MISSING_VARIABLES";

/** The minimum a screened contact needs. */
export type ScreenableContact = {
  contactType: ContactType;
  contactId: string;
  email: string | null;
  name: string;
  vars: VariableValues;
};

export type Suppression = { scope: "MARKETING" | "ALL" };

export type ConsentMode = "SOFT_OPT_IN" | "EXPLICIT";

export type ScreenOptions = {
  purpose: "MARKETING" | "SERVICE";
  /** lower-cased email → suppression row */
  suppressions: Map<string, Suppression>;
  /** lower-cased email → marketingConsent (null = never asked) */
  consent: Map<string, boolean | null>;
  consentMode: ConsentMode;
  /** The texts the email renders (subject, body, …) — used to find variables. */
  templateTexts: (string | null | undefined)[];
};

export type ScreenedRecipient<C extends ScreenableContact = ScreenableContact> = {
  contact: C;
  email: string | null;
  included: boolean;
  reason: ExclusionReason | null;
  missingVariables: string[];
};

// Pragmatic address check: one @, a dot in the domain, no spaces, sane length.
const EMAIL_RE = /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[a-z]{2,}$/i;

export function normalizeEmail(email: string | null | undefined): string | null {
  const e = (email ?? "").trim().toLowerCase();
  return e || null;
}

export function isValidEmail(email: string | null | undefined): boolean {
  const e = normalizeEmail(email);
  return !!e && e.length <= 254 && EMAIL_RE.test(e) && !e.includes("..");
}

/**
 * Screens contacts in order. Exclusion order (first match wins): no email →
 * invalid → suppressed (ALL) → unsubscribed from marketing → no consent →
 * duplicate address → missing variables. Duplicates are checked *after*
 * suppression so a suppressed first copy doesn't make a second copy "duplicate".
 */
export function screenRecipients<C extends ScreenableContact>(contacts: C[], opts: ScreenOptions): ScreenedRecipient<C>[] {
  const uses = extractVariables(...opts.templateTexts).filter((v) => !v.hasFallback);
  const seen = new Set<string>();
  return contacts.map((contact) => {
    const email = normalizeEmail(contact.email);
    const out = (reason: ExclusionReason | null, missingVariables: string[] = []): ScreenedRecipient<C> => ({
      contact,
      email,
      included: reason === null,
      reason,
      missingVariables,
    });
    if (!email) return out("NO_EMAIL");
    if (!isValidEmail(email)) return out("INVALID_EMAIL");
    const suppression = opts.suppressions.get(email);
    if (suppression?.scope === "ALL") return out("SUPPRESSED");
    if (suppression && opts.purpose === "MARKETING") return out("UNSUBSCRIBED");
    if (opts.purpose === "MARKETING") {
      const consent = opts.consent.get(email);
      if (consent === false) return out("NO_CONSENT");
      if (opts.consentMode === "EXPLICIT" && consent !== true) return out("NO_CONSENT");
    }
    if (seen.has(email)) return out("DUPLICATE");
    const missing = uses
      .filter((v) => {
        const value = contact.vars[v.name];
        return value === null || value === undefined || String(value).trim() === "";
      })
      .map((v) => v.name);
    if (missing.length) return out("MISSING_VARIABLES", missing);
    seen.add(email);
    return out(null);
  });
}

export function summarizeScreening(rows: ScreenedRecipient[]) {
  const excluded: Record<string, number> = {};
  let included = 0;
  for (const r of rows) {
    if (r.included) included += 1;
    else excluded[r.reason!] = (excluded[r.reason!] ?? 0) + 1;
  }
  return { total: rows.length, included, excludedCount: rows.length - included, excluded };
}

/** Stable per-(campaign, address) key: the DB-level guarantee against double sends. */
export function campaignIdempotencyKey(campaignId: string, email: string): string {
  return `campaign:${campaignId}:${email.trim().toLowerCase()}`;
}

export function automationIdempotencyKey(executionId: string, stepKey: string): string {
  return `automation:${executionId}:${stepKey}`;
}
