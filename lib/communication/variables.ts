/**
 * Dynamic variable system shared by email and WhatsApp templates.
 * Client-safe: no server imports.
 *
 * Syntax: {{variable_name}} or {{variable_name|fallback text}}. A fallback
 * is used when the contact's value is empty; without one, an empty value is
 * a *missing* variable and the recipient is excluded before sending — an
 * unresolved placeholder is never sent.
 */
import type { CommAudienceKey } from "@/lib/communication/constants";

export type VariableGroup = "lead" | "student" | "teacher" | "other";

export type VariableDef = {
  name: string;
  label: string;
  group: VariableGroup;
  example: string;
  /** Audiences whose records can resolve it. */
  audiences: CommAudienceKey[];
};

const ALL: CommAudienceKey[] = ["LEADS", "STUDENTS", "TEACHERS", "ONBOARDED_TEACHERS"];
const TEACHER_AUDIENCES: CommAudienceKey[] = ["TEACHERS", "ONBOARDED_TEACHERS"];

export const VARIABLES: VariableDef[] = [
  // Lead
  { name: "lead_name", label: "Lead name", group: "lead", example: "Priya Sharma", audiences: ["LEADS"] },
  { name: "lead_email", label: "Lead email", group: "lead", example: "priya@example.com", audiences: ["LEADS"] },
  { name: "lead_phone", label: "Lead phone", group: "lead", example: "+91 98765 43210", audiences: ["LEADS"] },
  { name: "lead_source", label: "Lead source", group: "lead", example: "Website", audiences: ["LEADS"] },
  { name: "lead_status", label: "Lead status", group: "lead", example: "Contacted", audiences: ["LEADS"] },
  { name: "assigned_counsellor", label: "Assigned counsellor", group: "lead", example: "Anita", audiences: ["LEADS", "STUDENTS"] },
  // Student
  { name: "student_name", label: "Student name", group: "student", example: "Aarav", audiences: ["LEADS", "STUDENTS"] },
  { name: "student_id", label: "Student ID", group: "student", example: "A07", audiences: ["STUDENTS"] },
  { name: "parent_name", label: "Parent name", group: "student", example: "Rahul Sharma", audiences: ["LEADS", "STUDENTS"] },
  { name: "class_name", label: "Class", group: "student", example: "Class 8", audiences: ["LEADS", "STUDENTS"] },
  { name: "board", label: "Board", group: "student", example: "CBSE", audiences: ["LEADS", "STUDENTS"] },
  { name: "package_name", label: "Package name", group: "student", example: "Maths — 24 classes", audiences: ["STUDENTS"] },
  // Teacher
  { name: "teacher_name", label: "Teacher name", group: "teacher", example: "Meera Iyer", audiences: TEACHER_AUDIENCES },
  { name: "teacher_id", label: "Teacher ID", group: "teacher", example: "M012", audiences: TEACHER_AUDIENCES },
  { name: "teacher_email", label: "Teacher email", group: "teacher", example: "meera@example.com", audiences: TEACHER_AUDIENCES },
  { name: "teacher_phone", label: "Teacher phone", group: "teacher", example: "+91 91234 56789", audiences: TEACHER_AUDIENCES },
  { name: "qualification", label: "Qualification", group: "teacher", example: "M.Sc. Mathematics", audiences: TEACHER_AUDIENCES },
  { name: "onboarding_status", label: "Onboarding status", group: "teacher", example: "Under review", audiences: TEACHER_AUDIENCES },
  // Other
  { name: "demo_date", label: "Demo date", group: "other", example: "12 Dec 2026", audiences: ["LEADS"] },
  { name: "demo_time", label: "Demo time", group: "other", example: "5:00 pm IST", audiences: ["LEADS"] },
  { name: "fee_amount", label: "Fee amount", group: "other", example: "₹4,800", audiences: ["STUDENTS"] },
  { name: "payment_link", label: "Payment link", group: "other", example: "https://rzp.io/l/abc123", audiences: ["STUDENTS"] },
  { name: "company_name", label: "Company name", group: "other", example: "Remedial One", audiences: ALL },
  { name: "support_email", label: "Support email", group: "other", example: "support@example.com", audiences: ALL },
  { name: "support_number", label: "Support number", group: "other", example: "+91 90000 00000", audiences: ALL },
];

export const VARIABLE_NAMES = new Set(VARIABLES.map((v) => v.name));
const BY_NAME = new Map(VARIABLES.map((v) => [v.name, v]));

export function variableDef(name: string): VariableDef | undefined {
  return BY_NAME.get(name);
}

// {{ name }} or {{ name | fallback }}. Names are lower snake case.
const TOKEN = /\{\{\s*([a-zA-Z0-9_]+)\s*(?:\|([^}]*))?\}\}/g;

export type VariableUse = { name: string; hasFallback: boolean };

/** Every variable referenced in the given texts (deduplicated, in order). */
export function extractVariables(...texts: (string | null | undefined)[]): VariableUse[] {
  const seen = new Map<string, VariableUse>();
  for (const text of texts) {
    if (!text) continue;
    for (const match of text.matchAll(TOKEN)) {
      const name = match[1];
      const hasFallback = match[2] !== undefined && match[2].trim() !== "";
      const prev = seen.get(name);
      // A variable is only "safe" if *every* use has a fallback.
      if (!prev) seen.set(name, { name, hasFallback });
      else if (!hasFallback) prev.hasFallback = false;
    }
  }
  return [...seen.values()];
}

export function extractVariableNames(...texts: (string | null | undefined)[]): string[] {
  return extractVariables(...texts).map((v) => v.name);
}

/** Variables that aren't in the catalog — a template with these can't be saved. */
export function unknownVariables(...texts: (string | null | undefined)[]): string[] {
  return extractVariableNames(...texts).filter((name) => !VARIABLE_NAMES.has(name));
}

/**
 * Variables a template uses that the audience's records can never resolve
 * and that have no fallback, e.g. {{teacher_name}} in a Leads campaign.
 */
export function incompatibleVariables(audience: CommAudienceKey, ...texts: (string | null | undefined)[]): string[] {
  return extractVariables(...texts)
    .filter((v) => !v.hasFallback)
    .filter((v) => {
      const def = BY_NAME.get(v.name);
      return def ? !def.audiences.includes(audience) : true;
    })
    .map((v) => v.name);
}

export type VariableValues = Record<string, string | null | undefined>;

export type RenderResult = { text: string; missing: string[] };

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * Substitutes variables. `html: true` escapes values (contact data is
 * untrusted). Missing = referenced, empty, and no fallback; those tokens are
 * left in `text` so callers can never mistake the result for sendable — they
 * must check `missing` first.
 */
export function renderVariables(template: string, values: VariableValues, opts: { html?: boolean } = {}): RenderResult {
  const missing = new Set<string>();
  const text = template.replace(TOKEN, (token, name: string, fallback: string | undefined) => {
    const raw = values[name];
    const value = typeof raw === "string" ? raw.trim() : raw == null ? "" : String(raw);
    if (value) return opts.html ? escapeHtml(value) : value;
    const fb = fallback?.trim();
    if (fb) return opts.html ? escapeHtml(fb) : fb;
    missing.add(name);
    return token;
  });
  return { text, missing: [...missing] };
}

/** True if any {{…}} token survives — the last-line guard before sending. */
export function hasUnresolvedTokens(text: string): boolean {
  TOKEN.lastIndex = 0;
  return /\{\{\s*[a-zA-Z0-9_]+\s*(?:\|[^}]*)?\}\}/.test(text);
}

/** Example values for previews. */
export function exampleValues(): Record<string, string> {
  return Object.fromEntries(VARIABLES.map((v) => [v.name, v.example]));
}
