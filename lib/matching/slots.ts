// Preferred-slot format shared by leads and StudentSubjectRequirement:
//   "17:00-18:00"      — that hour on any day
//   "Mon 17:00-18:00"  — that hour on Mondays
// Times are on the platform clock (lib/time/platform.ts). Pure and
// client-safe; the slot picker, the validators and the matcher all use it.

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type ParsedSlot = {
  raw: string;
  /** 0 = Sunday … 6 = Saturday (JS Date#getDay), or null for "any day". */
  dayOfWeek: number | null;
  startMinutes: number;
  endMinutes: number;
};

export const SLOT_PATTERN = /^(?:(Sun|Mon|Tue|Wed|Thu|Fri|Sat) )?([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-4]):([0-5]\d)$/;

export function parseSlot(raw: string): ParsedSlot | null {
  const match = SLOT_PATTERN.exec(raw.trim());
  if (!match) return null;
  const [, day, sh, sm, eh, em] = match;
  const startMinutes = Number(sh) * 60 + Number(sm);
  const endMinutes = Number(eh) * 60 + Number(em);
  if (endMinutes <= startMinutes || endMinutes > 24 * 60) return null;
  return {
    raw: raw.trim(),
    dayOfWeek: day ? WEEKDAYS.indexOf(day as Weekday) : null,
    startMinutes,
    endMinutes,
  };
}

export function isValidSlot(raw: string): boolean {
  return parseSlot(raw) !== null;
}

function hhmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h >= 12 && h < 24 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "Mon 5 PM – 6 PM" / "5 PM – 6 PM (any day)". Unparseable input is returned as-is. */
export function formatSlot(raw: string): string {
  const slot = parseSlot(raw);
  if (!slot) return raw;
  const range = `${hhmm(slot.startMinutes)} – ${hhmm(slot.endMinutes)}`;
  return slot.dayOfWeek === null ? `${range} (any day)` : `${WEEKDAYS[slot.dayOfWeek]} ${range}`;
}

export function buildSlot(day: Weekday | null, startHour: number, durationHours = 1): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day ? `${day} ` : ""}${pad(startHour)}:00-${pad(Math.min(24, startHour + durationHours))}:00`;
}
