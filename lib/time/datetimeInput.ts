import { PLATFORM_TIMEZONE, zonedInstant, zonedParts } from "@/lib/time/platform";

/**
 * <input type="datetime-local"> gives a wall-clock value ("2026-12-06T15:00")
 * with NO timezone. Sent as-is, the server parses it in its own zone (UTC on
 * Vercel) — 3:00 PM IST got stored as 3:00 PM UTC = 8:30 PM IST. These
 * helpers pin the value to the platform zone (IST) on both directions, no
 * matter where the admin's browser or the server is.
 */

/** "2026-12-06T15:00" (IST wall clock) → ISO instant. Null when empty/invalid. */
export function platformInputToIso(value: string | undefined | null, timeZone: string = PLATFORM_TIMEZONE): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value ?? "");
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  return zonedInstant(y, mo, d, h * 60 + mi, timeZone).toISOString();
}

/** ISO instant → "2026-12-06T15:00" in IST, for prefilling a datetime-local input. */
export function isoToPlatformInput(iso: string | Date, timeZone: string = PLATFORM_TIMEZONE): string {
  const p = zonedParts(new Date(iso), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** "6 Dec 2026, 3:00 pm IST" — the one display format for demo times. */
export function formatPlatformDateTime(iso: string | Date | null | undefined, timeZone: string = PLATFORM_TIMEZONE): string {
  if (!iso) return "—";
  const text = new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone });
  return timeZone === "Asia/Kolkata" ? `${text} IST` : text;
}
