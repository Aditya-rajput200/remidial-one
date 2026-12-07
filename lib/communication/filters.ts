/**
 * Audience filter definitions + a pure evaluator. Client-safe.
 *
 * The same FilterGroup shape is used for campaign segmentation, an
 * automation's entry filter and its CONDITION steps, and it is always
 * evaluated by `matchesFilter` against a contact's normalised `fields` — so
 * the count an admin sees in the builder is computed by exactly the code
 * that decides who gets the email.
 */
import {
  LEAD_STAGES,
  MENTOR_STATUSES,
  TEACHER_LEAD_STATUSES,
  humanize,
  type CommAudienceKey,
} from "@/lib/communication/constants";

export type FieldType = "enum" | "text" | "multi" | "date" | "number" | "boolean";

export type FilterOp =
  | "in"
  | "not_in"
  | "eq"
  | "neq"
  | "contains"
  | "not_contains"
  | "has_any"
  | "has_none"
  | "before"
  | "after"
  | "within_last_days"
  | "more_than_days_ago"
  | "gt"
  | "lt"
  | "is_true"
  | "is_false"
  | "is_empty"
  | "not_empty";

export type FilterValue = string | number | string[] | null | undefined;

export type FilterRule = { field: string; op: FilterOp; value?: FilterValue };

export type FilterGroup = { combinator: "AND" | "OR"; rules: FilterRule[]; groups?: FilterGroup[] };

/** Dynamic option lists, served by GET /api/admin/communication/audience/options. */
export type OptionsSource = "counsellors" | "leadSources" | "subjects" | "packages" | "boards" | "classes" | "qualifications";

export type FieldDef = {
  key: string;
  label: string;
  type: FieldType;
  options?: { value: string; label: string }[];
  optionsSource?: OptionsSource;
};

const opt = (values: readonly string[]) => values.map((v) => ({ value: v, label: humanize(v) }));

export const AUDIENCE_FIELDS: Record<CommAudienceKey, FieldDef[]> = {
  LEADS: [
    { key: "stage", label: "Lead status", type: "enum", options: opt(LEAD_STAGES) },
    { key: "source", label: "Lead source", type: "enum", optionsSource: "leadSources" },
    { key: "assigned_counsellor", label: "Assigned counsellor", type: "enum", optionsSource: "counsellors" },
    { key: "class", label: "Class", type: "enum", optionsSource: "classes" },
    { key: "board", label: "Board", type: "enum", optionsSource: "boards" },
    { key: "lead_type", label: "Lead type", type: "enum", options: opt(["PARENT", "STUDENT", "TEACHER", "OTHER"]) },
    { key: "priority", label: "Priority", type: "enum", options: opt(["LOW", "MEDIUM", "HIGH", "URGENT"]) },
    { key: "subjects", label: "Subjects", type: "multi", optionsSource: "subjects" },
    { key: "registered_at", label: "Registration date", type: "date" },
    { key: "last_follow_up", label: "Last follow-up date", type: "date" },
    { key: "has_demo", label: "Has a scheduled demo", type: "boolean" },
  ],
  STUDENTS: [
    { key: "class", label: "Class", type: "enum", optionsSource: "classes" },
    { key: "board", label: "Board", type: "enum", optionsSource: "boards" },
    { key: "package", label: "Package", type: "multi", optionsSource: "packages" },
    { key: "account_status", label: "Active / inactive", type: "enum", options: [{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }] },
    { key: "enrolled_at", label: "Enrollment date", type: "date" },
    { key: "has_active_package", label: "Has an active package", type: "boolean" },
    { key: "payment_pending", label: "Payment pending", type: "boolean" },
    { key: "package_expires_at", label: "Package expiry date", type: "date" },
    { key: "assigned_counsellor", label: "Assigned counsellor", type: "enum", optionsSource: "counsellors" },
  ],
  TEACHERS: [
    {
      key: "status",
      label: "Teacher status",
      type: "enum",
      options: [...new Set([...TEACHER_LEAD_STATUSES, ...MENTOR_STATUSES])].map((v) => ({ value: v, label: humanize(v) })),
    },
    { key: "record", label: "Record type", type: "enum", options: [{ value: "LEAD", label: "Teacher lead" }, { value: "APPLICANT", label: "Applicant" }] },
    { key: "qualification", label: "Qualification", type: "text", optionsSource: "qualifications" },
    { key: "subjects", label: "Subject specialisation", type: "multi", optionsSource: "subjects" },
    { key: "registered_at", label: "Registration date", type: "date" },
  ],
  ONBOARDED_TEACHERS: [
    { key: "onboarding_status", label: "Onboarding status", type: "enum", options: [{ value: "ONBOARDED", label: "Onboarded" }, { value: "PENDING", label: "Onboarding incomplete" }] },
    { key: "verification_status", label: "Verification status", type: "enum", options: opt(MENTOR_STATUSES) },
    { key: "account_status", label: "Active / inactive", type: "enum", options: [{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }] },
    { key: "assigned_students", label: "Assigned students", type: "number" },
    { key: "subjects", label: "Subjects", type: "multi", optionsSource: "subjects" },
    { key: "onboarded_at", label: "Onboarding date", type: "date" },
  ],
};

export const OPS_BY_TYPE: Record<FieldType, { op: FilterOp; label: string }[]> = {
  enum: [
    { op: "in", label: "is any of" },
    { op: "not_in", label: "is none of" },
    { op: "is_empty", label: "is empty" },
    { op: "not_empty", label: "is set" },
  ],
  text: [
    { op: "contains", label: "contains" },
    { op: "not_contains", label: "does not contain" },
    { op: "eq", label: "is" },
    { op: "neq", label: "is not" },
    { op: "is_empty", label: "is empty" },
    { op: "not_empty", label: "is set" },
  ],
  multi: [
    { op: "has_any", label: "includes any of" },
    { op: "has_none", label: "includes none of" },
    { op: "is_empty", label: "is empty" },
    { op: "not_empty", label: "is set" },
  ],
  date: [
    { op: "after", label: "is after" },
    { op: "before", label: "is before" },
    { op: "within_last_days", label: "in the last N days" },
    { op: "more_than_days_ago", label: "more than N days ago" },
    { op: "is_empty", label: "is empty" },
    { op: "not_empty", label: "is set" },
  ],
  number: [
    { op: "gt", label: "greater than" },
    { op: "lt", label: "less than" },
    { op: "eq", label: "equals" },
  ],
  boolean: [
    { op: "is_true", label: "is yes" },
    { op: "is_false", label: "is no" },
  ],
};

/** Op takes no value input. */
export function opIsUnary(op: FilterOp): boolean {
  return op === "is_empty" || op === "not_empty" || op === "is_true" || op === "is_false";
}

export type FieldValue = string | number | boolean | string[] | null | undefined;
export type ContactFields = Record<string, FieldValue>;

const DAY = 86_400_000;

function asList(value: FilterValue): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v).toLowerCase());
  if (value === null || value === undefined || value === "") return [];
  return [String(value).toLowerCase()];
}

function isEmpty(v: FieldValue): boolean {
  return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
}

/** Start of a "YYYY-MM-DD" day (UTC) — or any parseable date string. */
function parseDay(value: FilterValue): number | null {
  if (typeof value !== "string" || !value) return null;
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value);
  return Number.isNaN(t) ? null : t;
}

export function matchesRule(fields: ContactFields, rule: FilterRule, now: Date = new Date()): boolean {
  const v = fields[rule.field];
  switch (rule.op) {
    case "is_empty":
      return isEmpty(v);
    case "not_empty":
      return !isEmpty(v);
    case "is_true":
      return v === true;
    case "is_false":
      return v !== true;
    case "in": {
      const list = asList(rule.value);
      return list.length > 0 && !isEmpty(v) && list.includes(String(v).toLowerCase());
    }
    case "not_in": {
      const list = asList(rule.value);
      return isEmpty(v) || !list.includes(String(v).toLowerCase());
    }
    case "eq":
      if (typeof v === "number") return v === Number(rule.value);
      return !isEmpty(v) && String(v).toLowerCase() === String(rule.value ?? "").toLowerCase();
    case "neq":
      return isEmpty(v) || String(v).toLowerCase() !== String(rule.value ?? "").toLowerCase();
    case "contains": {
      const needle = String(rule.value ?? "").toLowerCase().trim();
      return !!needle && !isEmpty(v) && String(v).toLowerCase().includes(needle);
    }
    case "not_contains": {
      const needle = String(rule.value ?? "").toLowerCase().trim();
      return !needle || isEmpty(v) || !String(v).toLowerCase().includes(needle);
    }
    case "has_any": {
      const list = asList(rule.value);
      const have = Array.isArray(v) ? v.map((x) => x.toLowerCase()) : isEmpty(v) ? [] : [String(v).toLowerCase()];
      return list.some((x) => have.includes(x));
    }
    case "has_none": {
      const list = asList(rule.value);
      const have = Array.isArray(v) ? v.map((x) => x.toLowerCase()) : isEmpty(v) ? [] : [String(v).toLowerCase()];
      return !list.some((x) => have.includes(x));
    }
    case "before":
    case "after": {
      const at = typeof v === "string" ? Date.parse(v) : NaN;
      const ref = parseDay(rule.value);
      if (Number.isNaN(at) || ref === null) return false;
      // "after 2026-12-01" includes the whole of Dec 1st? No — after means
      // strictly later than that day; before means strictly earlier.
      return rule.op === "before" ? at < ref : at >= ref + DAY;
    }
    case "within_last_days":
    case "more_than_days_ago": {
      const at = typeof v === "string" ? Date.parse(v) : NaN;
      const days = Number(rule.value);
      if (Number.isNaN(at) || !Number.isFinite(days) || days < 0) return false;
      const cutoff = now.getTime() - days * DAY;
      return rule.op === "within_last_days" ? at >= cutoff : at < cutoff;
    }
    case "gt":
      return typeof v === "number" && v > Number(rule.value);
    case "lt":
      return typeof v === "number" && v < Number(rule.value);
    default:
      return false;
  }
}

/** An empty group (no rules, no groups) matches everyone. */
export function matchesFilter(fields: ContactFields, group: FilterGroup | null | undefined, now: Date = new Date()): boolean {
  if (!group) return true;
  const results = [
    ...(group.rules ?? []).map((rule) => matchesRule(fields, rule, now)),
    ...(group.groups ?? []).map((g) => matchesFilter(fields, g, now)),
  ];
  if (results.length === 0) return true;
  return group.combinator === "OR" ? results.some(Boolean) : results.every(Boolean);
}

/** Problems with a filter for an audience (unknown fields / ops / values). */
export function validateFilter(audience: CommAudienceKey, group: FilterGroup | null | undefined, depth = 0): string[] {
  if (!group) return [];
  const errors: string[] = [];
  if (depth > 2) errors.push("Filters can only be nested two levels deep.");
  if (group.combinator !== "AND" && group.combinator !== "OR") errors.push("Each filter group needs AND or OR.");
  const fields = new Map(AUDIENCE_FIELDS[audience].map((f) => [f.key, f]));
  for (const rule of group.rules ?? []) {
    const def = fields.get(rule.field);
    if (!def) {
      errors.push(`"${rule.field}" isn't a filter for this audience.`);
      continue;
    }
    if (!OPS_BY_TYPE[def.type].some((o) => o.op === rule.op)) errors.push(`"${def.label}" can't use "${rule.op}".`);
    else if (!opIsUnary(rule.op) && (rule.value === undefined || rule.value === null || rule.value === "" || (Array.isArray(rule.value) && rule.value.length === 0)))
      errors.push(`"${def.label}" needs a value.`);
  }
  for (const g of group.groups ?? []) errors.push(...validateFilter(audience, g, depth + 1));
  return errors;
}

export function emptyFilter(): FilterGroup {
  return { combinator: "AND", rules: [], groups: [] };
}

export function filterRuleCount(group: FilterGroup | null | undefined): number {
  if (!group) return 0;
  return (group.rules?.length ?? 0) + (group.groups ?? []).reduce((n, g) => n + filterRuleCount(g), 0);
}
