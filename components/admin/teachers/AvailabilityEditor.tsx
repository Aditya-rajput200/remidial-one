"use client";

import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { fetchJson } from "@/lib/client/apiCache";
import { toast, toastError } from "@/lib/toast";
import { cn } from "@/lib/cn";
import { formatDate } from "@/components/admin/leads/LeadUi";

type Window = { dayOfWeek: number; startHour: number; endHour: number };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_INDEX = [1, 2, 3, 4, 5, 6, 0]; // Mon-first display, JS getDay values
const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00–23:00

function hourLabel(h: number) {
  const suffix = h >= 12 ? "pm" : "am";
  return `${h % 12 === 0 ? 12 : h % 12}${suffix}`;
}

/** Hour cells → contiguous windows per day (a gap = a break). */
function toWindows(cells: Set<string>): Window[] {
  const out: Window[] = [];
  for (const day of DAY_INDEX) {
    let start: number | null = null;
    for (let h = 0; h <= 24; h += 1) {
      const on = h < 24 && cells.has(`${day}:${h}`);
      if (on && start === null) start = h;
      if (!on && start !== null) {
        out.push({ dayOfWeek: day, startHour: start, endHour: h });
        start = null;
      }
    }
  }
  return out;
}

function toCells(windows: Window[]): Set<string> {
  const s = new Set<string>();
  for (const w of windows) for (let h = w.startHour; h < w.endHour; h += 1) s.add(`${w.dayOfWeek}:${h}`);
  return s;
}

/**
 * Weekly availability grid + caps + date-specific leave. `endpoint` is the
 * admin route for a teacher (/api/admin/mentors/[id]); the grid saves with
 * PUT {endpoint}/availability, leave with {endpoint}/unavailability.
 */
export function AvailabilityEditor({
  endpoint,
  initial,
  caps,
  leave,
  editable,
  onSaved,
}: {
  endpoint: string;
  initial: Window[];
  caps: { timezone: string | null; maxStudents: number | null; maxClassesPerDay: number | null; maxHoursPerWeek: number | null };
  leave: { id: string; startsAt: string; endsAt: string; reason: string | null }[];
  editable: boolean;
  onSaved: () => void | Promise<void>;
}) {
  const [cells, setCells] = useState(() => toCells(initial));
  const [tz, setTz] = useState(caps.timezone ?? "");
  const [maxStudents, setMaxStudents] = useState(caps.maxStudents?.toString() ?? "");
  const [maxPerDay, setMaxPerDay] = useState(caps.maxClassesPerDay?.toString() ?? "");
  const [maxHours, setMaxHours] = useState(caps.maxHoursPerWeek?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [drag, setDrag] = useState<null | boolean>(null);
  const windows = useMemo(() => toWindows(cells), [cells]);
  const weeklyHours = windows.reduce((s, w) => s + (w.endHour - w.startHour), 0);

  function paint(key: string, value: boolean) {
    setCells((prev) => {
      const next = new Set(prev);
      if (value) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  const num = (v: string) => (v.trim() === "" ? null : Math.max(1, Math.round(Number(v))));

  async function save() {
    setSaving(true);
    try {
      await fetchJson(`${endpoint}/availability`, {
        method: "PUT",
        body: JSON.stringify({
          slots: windows,
          timezone: tz.trim() || null,
          maxStudents: num(maxStudents),
          maxClassesPerDay: num(maxPerDay),
          maxHoursPerWeek: num(maxHours),
        }),
      });
      toast.success("Availability saved");
      await onSaved();
    } catch (error) {
      toastError(error, "Could not save availability.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mb-2 text-xs text-muted">
          {editable ? "Click or drag across hours to mark when this teacher can teach. Gaps are breaks." : "Weekly availability"} ·{" "}
          <strong className="text-ink">{weeklyHours} h/week</strong> declared · platform time (IST unless the platform zone is changed)
        </p>
        <div className="overflow-x-auto" onMouseLeave={() => setDrag(null)} onMouseUp={() => setDrag(null)}>
          <table className="border-separate border-spacing-0.5 text-[11px] select-none">
            <thead>
              <tr>
                <th />
                {HOURS.map((h) => (
                  <th key={h} className="w-9 px-0.5 font-normal text-muted-2">
                    {hourLabel(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((label, i) => {
                const day = DAY_INDEX[i];
                return (
                  <tr key={label}>
                    <th className="pr-2 text-left font-medium text-ink">{label}</th>
                    {HOURS.map((h) => {
                      const key = `${day}:${h}`;
                      const on = cells.has(key);
                      return (
                        <td key={key} className="p-0">
                          <button
                            type="button"
                            disabled={!editable}
                            aria-label={`${label} ${hourLabel(h)} ${on ? "available" : "unavailable"}`}
                            aria-pressed={on}
                            onMouseDown={() => {
                              setDrag(!on);
                              paint(key, !on);
                            }}
                            onMouseEnter={() => drag !== null && paint(key, drag)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                paint(key, !on);
                              }
                            }}
                            className={cn(
                              "h-7 w-9 rounded border transition-colors",
                              on ? "border-lime bg-lime/70" : "border-border bg-surface",
                              editable && "hover:border-ink/40",
                            )}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Time zone
          <Input value={tz} onChange={(e) => setTz(e.target.value)} placeholder="Asia/Kolkata" disabled={!editable} className="h-10" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Max students
          <Input type="number" min={1} value={maxStudents} onChange={(e) => setMaxStudents(e.target.value)} disabled={!editable} className="h-10" placeholder="No limit" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Max classes / day
          <Input type="number" min={1} value={maxPerDay} onChange={(e) => setMaxPerDay(e.target.value)} disabled={!editable} className="h-10" placeholder="No limit" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Max teaching hours / week
          <Input type="number" min={1} value={maxHours} onChange={(e) => setMaxHours(e.target.value)} disabled={!editable} className="h-10" placeholder="No limit" />
        </label>
      </div>
      {editable ? (
        <div className="flex justify-end">
          <Button size="sm" variant="primary-black" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save availability"}
          </Button>
        </div>
      ) : null}

      <LeaveList endpoint={endpoint} leave={leave} editable={editable} onChanged={onSaved} />
    </div>
  );
}

export function LeaveList({
  endpoint,
  leave,
  editable,
  onChanged,
}: {
  endpoint: string;
  leave: { id: string; startsAt: string; endsAt: string; reason: string | null }[];
  editable: boolean;
  onChanged: () => void | Promise<void>;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!from || !to) return toast.error("Choose a start and end.");
    setBusy(true);
    try {
      const res = await fetchJson<{ warning: string | null }>(`${endpoint}/unavailability`, {
        method: "POST",
        body: JSON.stringify({ startsAt: new Date(from).toISOString(), endsAt: new Date(to).toISOString(), reason: reason.trim() || null }),
      });
      toast.success("Unavailable period added", { description: res.warning ?? undefined });
      setFrom("");
      setTo("");
      setReason("");
      await onChanged();
    } catch (error) {
      toastError(error, "Could not add the period.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await fetchJson(`${endpoint}/unavailability/${id}`, { method: "DELETE" });
      toast.success("Removed");
      await onChanged();
    } catch (error) {
      toastError(error, "Could not remove it.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-t border-border pt-4">
      <h3 className="text-sm font-semibold text-ink">Unavailable dates</h3>
      <p className="text-xs text-muted">Leave, exams or appointments. Nothing can be booked in these periods.</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {leave.length === 0 ? <li className="text-xs text-muted-2">None upcoming.</li> : null}
        {leave.map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-xs">
            <span>
              {formatDate(l.startsAt, true)} → {formatDate(l.endsAt, true)}
              {l.reason ? <span className="text-muted"> · {l.reason}</span> : null}
            </span>
            {editable ? (
              <button type="button" aria-label="Remove period" disabled={busy} onClick={() => remove(l.id)} className="text-muted hover:text-error">
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {editable ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" className="h-10" />
          <Input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" className="h-10" />
          <Input placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" className="h-10" />
          <Button size="sm" variant="secondary-outline" onClick={add} disabled={busy}>
            Add
          </Button>
        </div>
      ) : null}
    </div>
  );
}
