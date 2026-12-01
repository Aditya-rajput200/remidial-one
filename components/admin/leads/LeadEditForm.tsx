"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { FormField } from "@/components/ui/FormField";
import { fetchJson } from "@/lib/client/apiCache";
import { toast, toastError } from "@/lib/toast";
import { buildSlot, formatSlot, WEEKDAYS, type Weekday } from "@/lib/matching/slots";
import { formatMoney } from "./LeadUi";

export type LeadFormValues = {
  parentName: string;
  studentName: string;
  relation: string;
  email: string | null;
  phone: string;
  whatsapp: string | null;
  leadType: string;
  priority: string;
  source: string | null;
  communicationPreference: string | null;
  preferredLanguage: string | null;
  classBand: string | null;
  board: string | null;
  school: string | null;
  subjects: string[];
  learningGoals: string | null;
  focusArea: string | null;
  city: string | null;
  country: string | null;
  residency: string | null;
  timezone: string | null;
  learningMode: string | null;
  expectedStartDate: string | null;
  preferredSlots: string[];
  budget: string | null;
  interestedPackageId: string | null;
  selectedPackageId: string | null;
  ebookDownloadedAt: string | null;
  demoRequestedAt: string | null;
  message: string | null;
  internalNotes: string | null;
};

export type LeadOptions = {
  counselors: { id: string; name: string; role: string }[];
  packages: { id: string; name: string; classCount: number | null; priceMinor: number; currency: string }[];
  subjects: { id: string; name: string }[];
  grades: { id: string; name: string }[];
};

const BOARDS = ["CBSE", "ICSE", "State Board", "IB", "IGCSE", "Other"];
const sel =
  "h-12 w-full rounded-xl border border-border bg-white px-4 text-[15px] text-ink focus:border-ink/40 focus:outline-none";

/**
 * One form for the whole lead, used to create (POST /api/admin/leads) and
 * to edit (PATCH /api/admin/leads/[id]). Nothing is mandatory beyond a name
 * and phone — the brief lets counsellors fill gaps during follow-up.
 */
export function LeadEditForm({
  initial,
  options,
  leadId,
  onSaved,
  onCancel,
}: {
  initial: Partial<LeadFormValues>;
  options: LeadOptions | undefined;
  leadId?: string;
  onSaved: (id: string) => void;
  onCancel?: () => void;
}) {
  const [v, setV] = useState<LeadFormValues>({
    parentName: "",
    studentName: "",
    relation: "parent",
    email: null,
    phone: "",
    whatsapp: null,
    leadType: "PARENT",
    priority: "MEDIUM",
    source: leadId ? null : "manual",
    communicationPreference: null,
    preferredLanguage: null,
    classBand: null,
    board: null,
    school: null,
    subjects: [],
    learningGoals: null,
    focusArea: null,
    city: null,
    country: null,
    residency: null,
    timezone: null,
    learningMode: null,
    expectedStartDate: null,
    preferredSlots: [],
    budget: null,
    interestedPackageId: null,
    selectedPackageId: null,
    ebookDownloadedAt: null,
    demoRequestedAt: null,
    message: null,
    internalNotes: null,
    ...initial,
  });
  const router = useRouter();
  const [assignTo, setAssignTo] = useState("");
  const [saving, setSaving] = useState(false);
  const [slotDay, setSlotDay] = useState<"" | Weekday>("");
  const [slotHour, setSlotHour] = useState(17);

  const set = <K extends keyof LeadFormValues>(key: K, value: LeadFormValues[K]) => setV((prev) => ({ ...prev, [key]: value }));
  const text = (key: keyof LeadFormValues) => ({
    value: (v[key] as string | null) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      set(key, (e.target.value || null) as never),
  });

  function toggleSubject(name: string) {
    set("subjects", v.subjects.includes(name) ? v.subjects.filter((s) => s !== name) : [...v.subjects, name]);
  }

  function addSlot() {
    const slot = buildSlot(slotDay || null, slotHour);
    if (v.preferredSlots.includes(slot)) return;
    if (v.preferredSlots.length >= 3) {
      toast.error("Up to three preferred slots — remove one first.");
      return;
    }
    set("preferredSlots", [...v.preferredSlots, slot]);
  }

  async function submit(e: React.FormEvent, force = false) {
    e.preventDefault();
    if (!v.studentName.trim() && !v.parentName.trim()) {
      toast.error("Enter at least the student's or parent's name.");
      return;
    }
    if (!v.phone.trim()) {
      toast.error("Enter a phone number.");
      return;
    }
    setSaving(true);
    const payload = {
      ...v,
      studentName: v.studentName.trim() || v.parentName.trim(),
      expectedStartDate: v.expectedStartDate || null,
      ebookDownloaded: Boolean(v.ebookDownloadedAt),
      demoRequested: Boolean(v.demoRequestedAt),
      ebookDownloadedAt: undefined,
      demoRequestedAt: undefined,
      ...(leadId ? {} : { assignedCounselorId: assignTo || null, force }),
    };
    try {
      if (leadId) {
        await fetchJson(`/api/admin/leads/${leadId}`, { method: "PATCH", body: JSON.stringify(payload) });
        toast.success("Lead updated");
        onSaved(leadId);
      } else {
        const res = await fetch("/api/admin/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => ({}));
        if (res.status === 409 && body.existingId) {
          setSaving(false);
          toast.error(body.error, {
            action: { label: "Open existing", onClick: () => router.push(`/admin/leads/${body.existingId}`) },
            cancel: { label: "Create anyway", onClick: () => void submit(e, true) },
            duration: 15000,
          });
          return;
        }
        if (!res.ok) throw new Error(body.error ?? "Could not create the lead.");
        toast.success("Lead created");
        onSaved(body.id);
      }
    } catch (error) {
      toastError(error, "Could not save the lead.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => submit(e)} className="flex flex-col gap-6">
      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-ink">Contact</legend>
        <FormField label="Student name" htmlFor="studentName">
          <Input id="studentName" {...text("studentName")} />
        </FormField>
        <FormField label="Parent / guardian name" htmlFor="parentName">
          <Input id="parentName" {...text("parentName")} />
        </FormField>
        <FormField label="Phone (with country code)" htmlFor="phone">
          <Input id="phone" inputMode="tel" {...text("phone")} placeholder="+91 98765 43210" />
        </FormField>
        <FormField label="WhatsApp" htmlFor="whatsapp" hint="Leave blank if same as phone.">
          <Input id="whatsapp" inputMode="tel" {...text("whatsapp")} />
        </FormField>
        <FormField label="Email" htmlFor="email">
          <Input id="email" type="email" {...text("email")} />
        </FormField>
        <FormField label="Who is this?" htmlFor="leadType">
          <select id="leadType" className={sel} value={v.leadType} onChange={(e) => set("leadType", e.target.value)}>
            <option value="PARENT">Parent (for their child)</option>
            <option value="STUDENT">Student</option>
            <option value="TEACHER">Prospective teacher</option>
            <option value="OTHER">Other</option>
          </select>
        </FormField>
        <FormField label="Communication preference" htmlFor="comm">
          <select id="comm" className={sel} {...text("communicationPreference")}>
            <option value="">Not specified</option>
            <option value="CALL">Phone call</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="EMAIL">Email</option>
          </select>
        </FormField>
        <FormField label="Preferred language" htmlFor="lang">
          <Input id="lang" {...text("preferredLanguage")} placeholder="English, Hindi…" />
        </FormField>
      </fieldset>

      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-ink">Academic</legend>
        <FormField label="Current class" htmlFor="classBand">
          <select id="classBand" className={sel} {...text("classBand")}>
            <option value="">Not specified</option>
            {v.classBand && !options?.grades.some((g) => g.name === v.classBand) ? (
              <option value={v.classBand}>{v.classBand}</option>
            ) : null}
            {options?.grades.map((g) => (
              <option key={g.id} value={g.name}>
                {g.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Board" htmlFor="board">
          <select id="board" className={sel} {...text("board")}>
            <option value="">Not specified</option>
            {v.board && !BOARDS.includes(v.board) ? <option value={v.board}>{v.board}</option> : null}
            {BOARDS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="School" htmlFor="school">
          <Input id="school" {...text("school")} />
        </FormField>
        <FormField label="Learning mode" htmlFor="mode">
          <select id="mode" className={sel} {...text("learningMode")}>
            <option value="">Not specified</option>
            <option value="ONLINE">Online</option>
            <option value="OFFLINE">Offline</option>
            <option value="HYBRID">Hybrid</option>
          </select>
        </FormField>
        <div className="sm:col-span-2">
          <span className="text-sm font-medium text-ink">Subjects</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {(options?.subjects ?? []).map((s) => {
              const on = v.subjects.includes(s.name);
              return (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => toggleSubject(s.name)}
                  aria-pressed={on}
                  className={
                    on
                      ? "rounded-full border border-ink bg-ink px-3 py-1.5 text-sm text-white"
                      : "rounded-full border border-border bg-white px-3 py-1.5 text-sm text-ink hover:border-ink/40"
                  }
                >
                  {s.name}
                </button>
              );
            })}
            {v.subjects
              .filter((name) => !options?.subjects.some((s) => s.name === name))
              .map((name) => (
                <button
                  type="button"
                  key={name}
                  onClick={() => toggleSubject(name)}
                  className="rounded-full border border-ink bg-ink px-3 py-1.5 text-sm text-white"
                >
                  {name} ×
                </button>
              ))}
          </div>
        </div>
        <div className="sm:col-span-2">
          <FormField label="Main requirement / query" htmlFor="focusArea">
            <Input id="focusArea" {...text("focusArea")} placeholder="e.g. Weak in algebra, board exam in March" />
          </FormField>
        </div>
        <div className="sm:col-span-2">
          <FormField label="Academic difficulties / learning goals" htmlFor="goals">
            <Textarea id="goals" rows={3} {...text("learningGoals")} />
          </FormField>
        </div>
      </fieldset>

      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-ink">Location</legend>
        <FormField label="City" htmlFor="city">
          <Input id="city" {...text("city")} />
        </FormField>
        <FormField label="Country" htmlFor="country">
          <Input id="country" {...text("country")} />
        </FormField>
        <FormField label="Residency" htmlFor="residency">
          <select id="residency" className={sel} {...text("residency")}>
            <option value="">Not specified</option>
            <option value="INDIA">Indian resident</option>
            <option value="NRI">NRI</option>
            <option value="INTERNATIONAL">International student</option>
          </select>
        </FormField>
        <FormField label="Time zone" htmlFor="tz" hint="IANA name, e.g. Asia/Dubai. Used for demo emails.">
          <Input id="tz" {...text("timezone")} placeholder="Asia/Kolkata" />
        </FormField>
      </fieldset>

      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-ink">Requirement &amp; commercial</legend>
        <div className="sm:col-span-2">
          <span className="text-sm font-medium text-ink">Preferred class timings (up to 3, in order of preference)</span>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {v.preferredSlots.map((slot, i) => (
              <span key={slot} className="inline-flex items-center gap-1 rounded-full bg-lime-soft px-3 py-1 text-sm text-ink">
                <span className="text-xs text-muted">#{i + 1}</span> {formatSlot(slot)}
                <button
                  type="button"
                  aria-label={`Remove ${formatSlot(slot)}`}
                  onClick={() => set("preferredSlots", v.preferredSlots.filter((s) => s !== slot))}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select
              aria-label="Day"
              className="h-10 rounded-full border border-border bg-white px-3 text-sm"
              value={slotDay}
              onChange={(e) => setSlotDay(e.target.value as "" | Weekday)}
            >
              <option value="">Any day</option>
              {WEEKDAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              aria-label="Start hour"
              className="h-10 rounded-full border border-border bg-white px-3 text-sm"
              value={slotHour}
              onChange={(e) => setSlotHour(Number(e.target.value))}
            >
              {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => (
                <option key={h} value={h}>
                  {formatSlot(buildSlot(null, h)).replace(" (any day)", "")}
                </option>
              ))}
            </select>
            <Button type="button" size="sm" variant="secondary-outline" onClick={addSlot}>
              <Plus className="h-4 w-4" aria-hidden /> Add slot
            </Button>
          </div>
          {v.preferredSlots.length === 0 && initial.preferredSlots?.length === 0 && (initial as { preferredTime?: string }).preferredTime ? (
            <p className="mt-1 text-xs text-muted">Website form said: {(initial as { preferredTime?: string }).preferredTime}</p>
          ) : null}
        </div>
        <FormField label="Expected start date" htmlFor="start">
          <Input
            id="start"
            type="date"
            value={v.expectedStartDate ? v.expectedStartDate.slice(0, 10) : ""}
            onChange={(e) => set("expectedStartDate", e.target.value || null)}
          />
        </FormField>
        <FormField label="Budget" htmlFor="budget">
          <Input id="budget" {...text("budget")} placeholder="e.g. ₹4,000 / month" />
        </FormField>
        <FormField label="Interested package" htmlFor="interested">
          <select id="interested" className={sel} {...text("interestedPackageId")}>
            <option value="">None yet</option>
            {options?.packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {formatMoney(p.priceMinor, p.currency)}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Selected package" htmlFor="selected" hint="Setting this moves the lead to Package selected.">
          <select id="selected" className={sel} {...text("selectedPackageId")}>
            <option value="">None yet</option>
            {options?.packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {formatMoney(p.priceMinor, p.currency)}
              </option>
            ))}
          </select>
        </FormField>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--color-lime)]"
            checked={Boolean(v.ebookDownloadedAt)}
            onChange={(e) => set("ebookDownloadedAt", e.target.checked ? new Date().toISOString() : null)}
          />
          E-book downloaded
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--color-lime)]"
            checked={Boolean(v.demoRequestedAt)}
            onChange={(e) => set("demoRequestedAt", e.target.checked ? new Date().toISOString() : null)}
          />
          Demo requested
        </label>
        <FormField label="Priority" htmlFor="priority">
          <select id="priority" className={sel} value={v.priority} onChange={(e) => set("priority", e.target.value)}>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </select>
        </FormField>
        <FormField label="Source" htmlFor="source" hint="website, referral, campaign:diwali…">
          <Input id="source" {...text("source")} />
        </FormField>
        {!leadId ? (
          <FormField label="Assign counsellor" htmlFor="assign">
            <select id="assign" className={sel} value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
              <option value="">Leave unassigned</option>
              {options?.counselors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormField>
        ) : null}
        <div className="sm:col-span-2">
          <FormField label="Internal notes" htmlFor="notes">
            <Textarea id="notes" rows={3} {...text("internalNotes")} />
          </FormField>
        </div>
      </fieldset>

      <div className="sticky bottom-0 -mx-1 flex flex-wrap justify-end gap-2 border-t border-border bg-white px-1 py-3">
        {onCancel ? (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" variant="primary-black" size="sm" disabled={saving}>
          {saving ? "Saving…" : leadId ? "Save changes" : "Create lead"}
        </Button>
      </div>
    </form>
  );
}
