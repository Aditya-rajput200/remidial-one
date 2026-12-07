"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Phone,
  Mail,
  MessageCircle,
  Pencil,
  CalendarPlus,
  UserCheck,
  ArrowRightLeft,
  GraduationCap,
  Inbox,
} from "lucide-react";
import { fetchJson, invalidateApi, useApi } from "@/lib/client/apiCache";
import { AdminBreadcrumbs } from "@/components/admin/AdminBreadcrumbs";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { SkeletonDetailHeader, SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  DetailSection,
  Facts,
  LeadProgress,
  PriorityLabel,
  StageBadge,
  DemoStatusLabel,
  formatDate,
  formatMoney,
  stageLabel,
} from "@/components/admin/leads/LeadUi";
import { LeadEditForm, type LeadFormValues, type LeadOptions } from "@/components/admin/leads/LeadEditForm";
import { DemoList, type DemoRow } from "@/components/admin/demos/DemoList";
import { LeadEnrollmentPanel } from "@/components/admin/leads/LeadEnrollmentPanel";
import { LeadWhatsAppTemplates } from "@/components/admin/leads/LeadWhatsAppTemplates";
import {
  ACTIVITY_OUTCOME_LABEL,
  LEAD_STAGES,
  LEAD_STAGE_LABEL,
  LEAD_TYPE_LABEL,
  RESIDENCY_LABEL,
  formatLeadNumber,
  type ActivityOutcomeKey,
} from "@/lib/leads/stages";
import { formatSlot } from "@/lib/matching/slots";
import { confirmToast, toast, toastError } from "@/lib/toast";

type PackageLite = { id: string; name: string; priceMinor: number; currency: string; classCount: number | null };

type LeadDetail = LeadFormValues & {
  id: string;
  leadNumber: number;
  stage: string;
  stageChangedAt: string | null;
  preferredTime: string | null;
  lostReason: string | null;
  contactedAt: string | null;
  nextFollowUpAt: string | null;
  sourceDetail: string | null;
  createdAt: string;
  assignedAt: string | null;
  archivedAt: string | null;
  transferredAt: string | null;
  convertedAt: string | null;
  assignedCounselor: { id: string; name: string; email: string } | null;
  interestedPackage: PackageLite | null;
  selectedPackage: PackageLite | null;
  convertedStudent: {
    id: string;
    user: { name: string; email: string };
    packages: {
      id: string;
      name: string;
      status: string;
      priceMinor: number;
      currency: string;
      classesPurchased: number;
      payments: { status: string; amountMinor: number }[];
    }[];
  } | null;
  teacherLead: { id: string; status: string } | null;
  activities: {
    id: string;
    outcome: ActivityOutcomeKey;
    note: string | null;
    nextFollowUpAt: string | null;
    createdAt: string;
    author: { name: string };
  }[];
  stageEvents: {
    id: string;
    fromStage: string | null;
    toStage: string;
    automatic: boolean;
    reason: string | null;
    createdAt: string;
    actor: { name: string } | null;
  }[];
  demos: DemoRow[];
};

type DetailResponse = { lead: LeadDetail; can: { manage: boolean; demo: boolean; convert: boolean } };

export default function LeadDetailPage(props: PageProps<"/admin/leads/[id]">) {
  const { id } = use(props.params);
  const router = useRouter();
  const key = `/api/admin/leads/${id}`;
  const { data, error, refresh } = useApi<DetailResponse>(key);
  const { data: options } = useApi<LeadOptions>("/api/admin/leads/options");
  const [editing, setEditing] = useState(false);

  async function reload() {
    await refresh();
    invalidateApi("/api/admin/leads?");
  }

  if (error && !data) {
    return (
      <EmptyState
        icon={Inbox}
        title="Lead not available"
        description={error}
        action={<Button href="/admin/leads" variant="primary-black">Back to leads</Button>}
      />
    );
  }
  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        <SkeletonDetailHeader />
        <SkeletonTable rows={6} cols={2} />
      </div>
    );
  }

  const { lead, can } = data;
  const name = lead.studentName || lead.parentName || "Unnamed lead";
  const closed = lead.stage === "CONVERTED" || Boolean(lead.archivedAt);
  const lostFrom = lead.stage === "LOST" ? lead.stageEvents.find((e) => e.toStage === "LOST")?.fromStage : null;

  return (
    <div className="flex flex-col gap-5">
      <AdminBreadcrumbs
        items={[
          { name: "Leads", path: "/admin/leads" },
          { name: formatLeadNumber(lead.leadNumber), path: `/admin/leads/${lead.id}` },
        ]}
      />

      {/* A. Overview header + quick actions */}
      <header className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-2">
              <span>{formatLeadNumber(lead.leadNumber)}</span>
              <span aria-hidden>·</span>
              <span>{LEAD_TYPE_LABEL[lead.leadType as keyof typeof LEAD_TYPE_LABEL] ?? lead.leadType}</span>
              <span aria-hidden>·</span>
              <span>Created {formatDate(lead.createdAt, true)}</span>
            </div>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{name}</h1>
            {lead.parentName && lead.studentName ? (
              <p className="text-sm text-muted">Parent: {lead.parentName}</p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <StageBadge stage={lead.stage} />
              <PriorityLabel priority={lead.priority} />
              <span className="text-xs text-muted">
                Counsellor: {lead.assignedCounselor?.name ?? <span className="text-amber-700">unassigned</span>}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button href={`tel:${lead.phone}`} size="sm" variant="secondary-outline" aria-label={`Call ${lead.phone}`}>
              <Phone className="h-4 w-4" aria-hidden /> Call
            </Button>
            <Button
              href={`https://wa.me/${(lead.whatsapp || lead.phone).replace(/\D/g, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              variant="secondary-outline"
            >
              <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
            </Button>
            {lead.email ? (
              <Button href={`mailto:${lead.email}`} size="sm" variant="secondary-outline">
                <Mail className="h-4 w-4" aria-hidden /> Email
              </Button>
            ) : null}
          </div>
        </div>

        {lead.archivedAt ? (
          <div className="rounded-xl bg-surface p-3 text-sm text-muted">
            {lead.transferredAt ? (
              <>
                Sent to Teacher Leads on {formatDate(lead.transferredAt)}.{" "}
                {lead.teacherLead ? (
                  <Link className="font-medium text-ink underline" href="/admin/teacher-leads">
                    Open Teacher Leads
                  </Link>
                ) : null}
              </>
            ) : (
              <>Archived on {formatDate(lead.archivedAt)}.</>
            )}
          </div>
        ) : null}
        {lead.convertedStudent ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-lime-soft p-3 text-sm text-ink">
            <span>
              Converted to student <strong>{lead.convertedStudent.user.name}</strong> on {formatDate(lead.convertedAt)}.
            </span>
            <Button href={`/admin/students/${lead.convertedStudent.id}`} size="sm" variant="primary-black">
              <GraduationCap className="h-4 w-4" aria-hidden /> Open student
            </Button>
          </div>
        ) : null}

        {can.manage && !closed ? (
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <Button size="sm" variant="secondary-outline" onClick={() => setEditing((e) => !e)}>
              <Pencil className="h-4 w-4" aria-hidden /> {editing ? "Close editor" : "Edit"}
            </Button>
            {can.demo ? (
              <Button href={`/admin/leads/${lead.id}/book-demo`} size="sm" variant="primary-lime">
                <CalendarPlus className="h-4 w-4" aria-hidden /> Book a demo
              </Button>
            ) : null}
            {can.convert ? <ConvertButton lead={lead} /> : null}
            <TransferButton lead={lead} onDone={reload} />
          </div>
        ) : null}
      </header>

      <LeadProgress stage={lead.stage} lostFrom={lostFrom} />

      {can.manage && !closed ? <LeadWhatsAppTemplates leadId={lead.id} /> : null}

      {editing ? (
        <DetailSection title="Edit lead">
          <LeadEditForm
            leadId={lead.id}
            initial={lead}
            options={options}
            onCancel={() => setEditing(false)}
            onSaved={async () => {
              setEditing(false);
              await reload();
            }}
          />
        </DetailSection>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          <DetailSection title="Contact">
            <Facts
              items={[
                { label: "Phone", value: lead.phone },
                { label: "WhatsApp", value: lead.whatsapp ?? "Same as phone" },
                { label: "Email", value: lead.email ?? "—" },
                { label: "Relation of submitter", value: lead.relation },
                { label: "Communication preference", value: lead.communicationPreference ?? "—" },
                { label: "Preferred language", value: lead.preferredLanguage ?? "—" },
                {
                  label: "Location",
                  value: [lead.city, lead.country].filter(Boolean).join(", ") || "—",
                },
                {
                  label: "Residency / time zone",
                  value:
                    [lead.residency ? RESIDENCY_LABEL[lead.residency as keyof typeof RESIDENCY_LABEL] : null, lead.timezone]
                      .filter(Boolean)
                      .join(" · ") || "—",
                },
                { label: "Source", value: lead.source ?? "—" },
                { label: "Source detail", value: lead.sourceDetail ?? "—" },
              ]}
            />
          </DetailSection>

          {/* B. Academic requirements */}
          <DetailSection title="Academic requirements">
            <Facts
              items={[
                { label: "Class", value: lead.classBand ?? "—" },
                { label: "Board", value: lead.board ?? "—" },
                { label: "School", value: lead.school ?? "—" },
                { label: "Subjects", value: lead.subjects.length ? lead.subjects.join(", ") : "—" },
                { label: "Main requirement", value: lead.focusArea ?? "—" },
                { label: "Learning mode", value: lead.learningMode ?? "—" },
                {
                  label: "Preferred timings",
                  value: lead.preferredSlots.length
                    ? lead.preferredSlots.map((s, i) => `#${i + 1} ${formatSlot(s)}`).join(" · ")
                    : lead.preferredTime
                      ? `From form: ${lead.preferredTime}`
                      : "—",
                },
                { label: "Expected start", value: formatDate(lead.expectedStartDate) },
              ]}
            />
            {lead.learningGoals || lead.message ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {lead.learningGoals ? (
                  <div className="rounded-xl bg-surface p-3 text-sm">
                    <div className="mb-1 text-xs text-muted-2">Difficulties / goals</div>
                    <p className="whitespace-pre-wrap text-ink">{lead.learningGoals}</p>
                  </div>
                ) : null}
                {lead.message ? (
                  <div className="rounded-xl bg-surface p-3 text-sm">
                    <div className="mb-1 text-xs text-muted-2">Original message</div>
                    <p className="whitespace-pre-wrap text-ink">{lead.message}</p>
                  </div>
                ) : null}
              </div>
            ) : null}
          </DetailSection>

          {/* C. Counselling & follow-up */}
          <DetailSection title="Counselling & follow-up">
            {can.manage && !closed ? <ActivityLogger leadId={lead.id} onLogged={reload} /> : null}
            {lead.nextFollowUpAt ? (
              <p
                className={
                  new Date(lead.nextFollowUpAt) < new Date()
                    ? "mt-3 text-sm font-medium text-error"
                    : "mt-3 text-sm text-muted"
                }
              >
                Next follow-up: {formatDate(lead.nextFollowUpAt, true)}
              </p>
            ) : null}
            {lead.internalNotes ? (
              <div className="mt-3 rounded-xl bg-surface p-3 text-sm">
                <div className="mb-1 text-xs text-muted-2">Internal notes</div>
                <p className="whitespace-pre-wrap text-ink">{lead.internalNotes}</p>
              </div>
            ) : null}
            <ul className="mt-4 flex flex-col divide-y divide-border">
              {lead.activities.length === 0 ? (
                <li className="py-3 text-sm text-muted-2">No calls or notes logged yet.</li>
              ) : (
                lead.activities.map((a) => (
                  <li key={a.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-ink">{ACTIVITY_OUTCOME_LABEL[a.outcome] ?? a.outcome}</span>
                      <span className="text-xs text-muted-2">
                        {a.author.name} · {formatDate(a.createdAt, true)}
                      </span>
                    </div>
                    {a.note ? <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{a.note}</p> : null}
                    {a.nextFollowUpAt ? (
                      <p className="mt-1 text-xs text-muted-2">Follow-up set for {formatDate(a.nextFollowUpAt, true)}</p>
                    ) : null}
                  </li>
                ))
              )}
            </ul>
          </DetailSection>

          {/* Demos */}
          <DetailSection
            title="Demo classes"
            action={
              can.demo && !closed ? (
                <Button href={`/admin/leads/${lead.id}/book-demo`} size="sm" variant="secondary-outline">
                  <CalendarPlus className="h-4 w-4" aria-hidden /> Book a demo
                </Button>
              ) : null
            }
          >
            <DemoList demos={lead.demos} canManage={can.demo} onChanged={reload} showLead={false} />
          </DetailSection>

          {/* Enrollment form answers + paid demo bookings (2026-12-03) */}
          <LeadEnrollmentPanel leadId={lead.id} canManage={can.demo && !closed} onChanged={reload} />
        </div>

        <div className="flex flex-col gap-5">
          {can.manage ? <StageAndOwner lead={lead} options={options} onChanged={reload} /> : null}

          {/* D. Commercial */}
          <DetailSection title="Commercial">
            <Facts
              items={[
                { label: "Budget", value: lead.budget ?? "—" },
                {
                  label: "Interested package",
                  value: lead.interestedPackage
                    ? `${lead.interestedPackage.name} (${formatMoney(lead.interestedPackage.priceMinor, lead.interestedPackage.currency)})`
                    : "—",
                },
                {
                  label: "Selected package",
                  value: lead.selectedPackage
                    ? `${lead.selectedPackage.name} (${formatMoney(lead.selectedPackage.priceMinor, lead.selectedPackage.currency)})`
                    : "—",
                },
                { label: "E-book", value: lead.ebookDownloadedAt ? `Downloaded ${formatDate(lead.ebookDownloadedAt)}` : "Not downloaded" },
                { label: "Demo requested", value: lead.demoRequestedAt ? formatDate(lead.demoRequestedAt) : "No" },
                { label: "Demo status", value: <DemoStatusLabel status={lead.demos[0]?.status} /> },
                { label: "Payment status", value: <PaymentSummary lead={lead} /> },
                { label: "Conversion", value: lead.convertedStudent ? `Converted ${formatDate(lead.convertedAt)}` : "Not converted" },
              ]}
            />
          </DetailSection>

          {/* E. Activity history */}
          <DetailSection title="Activity history">
            <Timeline lead={lead} />
          </DetailSection>
        </div>
      </div>

      <div className="flex justify-start">
        <Button size="sm" variant="ghost" onClick={() => router.back()}>
          ← Back
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function PaymentSummary({ lead }: { lead: LeadDetail }) {
  const pkgs = lead.convertedStudent?.packages ?? [];
  if (pkgs.length === 0) return <span className="text-muted-2">No package assigned</span>;
  const latest = pkgs[0];
  const paid = latest.payments.filter((p) => p.status === "PAID").reduce((sum, p) => sum + p.amountMinor, 0);
  return (
    <span>
      {latest.name}: {latest.status.replace(/_/g, " ").toLowerCase()}
      {paid > 0 ? ` · ${formatMoney(paid, latest.currency)} received` : ""}
    </span>
  );
}

function ActivityLogger({ leadId, onLogged }: { leadId: string; onLogged: () => Promise<void> }) {
  const [outcome, setOutcome] = useState<ActivityOutcomeKey>("CALL_CONNECTED");
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await fetchJson(`/api/admin/leads/${leadId}/activities`, {
        method: "POST",
        body: JSON.stringify({
          outcome,
          note: note.trim() || undefined,
          nextFollowUpAt: followUp ? new Date(followUp).toISOString() : undefined,
        }),
      });
      setNote("");
      setFollowUp("");
      toast.success("Logged");
      await onLogged();
    } catch (error) {
      toastError(error, "Could not log this activity.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl border border-border p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Outcome
          <select
            className="h-11 rounded-xl border border-border bg-white px-3 text-sm text-ink"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as ActivityOutcomeKey)}
          >
            {(Object.keys(ACTIVITY_OUTCOME_LABEL) as ActivityOutcomeKey[])
              .filter((k) => k !== "CONVERTED")
              .map((k) => (
                <option key={k} value={k}>
                  {ACTIVITY_OUTCOME_LABEL[k]}
                </option>
              ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Next follow-up (optional)
          <Input type="datetime-local" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className="h-11" />
        </label>
      </div>
      <Textarea
        rows={3}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Call notes, the family's feedback, updated requirements, what was agreed…"
        aria-label="Notes"
      />
      <div className="flex justify-end">
        <Button type="submit" size="sm" variant="primary-black" disabled={saving}>
          {saving ? "Saving…" : "Log"}
        </Button>
      </div>
    </form>
  );
}

function StageAndOwner({
  lead,
  options,
  onChanged,
}: {
  lead: LeadDetail;
  options: LeadOptions | undefined;
  onChanged: () => Promise<void>;
}) {
  const [stage, setStage] = useState(lead.stage);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function saveStage() {
    if (stage === lead.stage) return;
    if (stage === "LOST" && !reason.trim()) {
      toast.error("Say why the lead was lost.");
      return;
    }
    setBusy(true);
    try {
      await fetchJson(`/api/admin/leads/${lead.id}/stage`, {
        method: "POST",
        body: JSON.stringify({ stage, reason: reason.trim() || undefined }),
      });
      toast.success(`Stage changed to ${stageLabel(stage)}`);
      setReason("");
      await onChanged();
    } catch (error) {
      toastError(error, "Could not change the stage.");
    } finally {
      setBusy(false);
    }
  }

  async function assign(counselorId: string) {
    setBusy(true);
    try {
      await fetchJson(`/api/admin/leads/${lead.id}/assign`, {
        method: "POST",
        body: JSON.stringify({ counselorId: counselorId || null }),
      });
      toast.success(counselorId ? "Lead assigned successfully" : "Lead unassigned");
      await onChanged();
    } catch (error) {
      toastError(error, "Could not assign the lead.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DetailSection title="Owner & stage">
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-xs text-muted">
          <span className="flex items-center gap-1">
            <UserCheck className="h-3.5 w-3.5" aria-hidden /> Assigned counsellor
          </span>
          <select
            className="h-11 rounded-xl border border-border bg-white px-3 text-sm text-ink"
            value={lead.assignedCounselor?.id ?? ""}
            disabled={busy || lead.stage === "CONVERTED"}
            onChange={(e) => assign(e.target.value)}
          >
            <option value="">Unassigned</option>
            {options?.counselors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Stage (moves automatically as you work; change it by hand only to correct it)
          <select
            className="h-11 rounded-xl border border-border bg-white px-3 text-sm text-ink"
            value={stage}
            disabled={busy || lead.stage === "CONVERTED"}
            onChange={(e) => setStage(e.target.value)}
          >
            {LEAD_STAGES.filter((s) => s !== "CONVERTED" || lead.stage === "CONVERTED").map((s) => (
              <option key={s} value={s}>
                {LEAD_STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        {stage !== lead.stage ? (
          <>
            <Textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={stage === "LOST" ? "Why was the lead lost? (required)" : "Reason (optional)"}
              aria-label="Reason for stage change"
            />
            <Button size="sm" variant="primary-black" onClick={saveStage} disabled={busy}>
              Change stage
            </Button>
          </>
        ) : null}
        {lead.stage === "LOST" && lead.lostReason ? (
          <p className="text-xs text-muted">Lost because: {lead.lostReason}</p>
        ) : null}
      </div>
    </DetailSection>
  );
}

function TransferButton({ lead, onDone }: { lead: LeadDetail; onDone: () => Promise<void> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (lead.convertedStudent || lead.teacherLead) return null;

  async function transfer() {
    const ok = await confirmToast("Send this inquiry to Teacher Leads?", {
      description:
        "It moves to the Teacher Leads funnel and leaves the active inquiry list. Its history is kept and linked. Use this only for prospective teachers.",
      confirmLabel: "Send to Teacher Leads",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await fetchJson(`/api/admin/leads/${lead.id}/transfer-teacher`, { method: "POST" });
      toast.success("Teacher lead transferred successfully");
      invalidateApi("/api/teacher-leads");
      await onDone();
      router.push("/admin/leads");
    } catch (error) {
      toastError(error, "Could not transfer this inquiry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" variant="ghost" onClick={transfer} disabled={busy}>
      <ArrowRightLeft className="h-4 w-4" aria-hidden /> Send to Teacher Leads
    </Button>
  );
}

/**
 * Hands off to the existing onboarding wizard with everything the lead knows,
 * plus the lead id, so the onboarding service links the student back and
 * refuses a second conversion (lib/students/onboarding.ts).
 */
function ConvertButton({ lead }: { lead: LeadDetail }) {
  const href = useMemo(() => {
    const p = new URLSearchParams({ counsellingRequestId: lead.id, name: lead.studentName || lead.parentName });
    // On a parent-submitted lead the email is the parent's: never make it the
    // student's login (see the comment in app/admin/inquiries).
    if (lead.email) {
      if (lead.relation === "student" || lead.leadType === "STUDENT") p.set("email", lead.email);
      else p.set("parentEmail", lead.email);
    }
    if (lead.parentName) p.set("parentName", lead.parentName);
    if (lead.phone) p.set("phone", lead.phone);
    if (lead.whatsapp) p.set("whatsapp", lead.whatsapp);
    if (lead.classBand) p.set("grade", lead.classBand);
    if (lead.board) p.set("board", lead.board);
    if (lead.school) p.set("school", lead.school);
    if (lead.city) p.set("city", lead.city);
    const goals = [lead.focusArea, lead.learningGoals].filter(Boolean).join("\n");
    if (goals) p.set("goals", goals);
    if (lead.preferredTime) p.set("preferredTime", lead.preferredTime);
    for (const s of lead.subjects) p.append("subject", s);
    for (const s of lead.preferredSlots) p.append("slot", s);
    // The demo teacher is the natural first pick for that subject.
    const completed = lead.demos.find((d) => d.status === "COMPLETED");
    if (completed) {
      p.set("demoMentorId", completed.mentor.id);
      p.set("demoSubjectId", completed.subject.id);
    }
    return `/admin/students/new?${p.toString()}`;
  }, [lead]);

  return (
    <Button href={href} size="sm" variant="primary-black">
      <GraduationCap className="h-4 w-4" aria-hidden /> Convert to student
    </Button>
  );
}

function Timeline({ lead }: { lead: LeadDetail }) {
  type Item = { at: string; title: string; detail?: string | null; who?: string | null };
  const items: Item[] = [
    { at: lead.createdAt, title: "Lead created", detail: lead.source ? `Source: ${lead.source}` : null },
    ...lead.stageEvents
      .filter((e) => e.fromStage !== null)
      .map((e) => ({
        at: e.createdAt,
        title: `${stageLabel(e.fromStage!)} → ${stageLabel(e.toStage)}`,
        detail: e.reason,
        who: e.automatic ? "Automatic" : e.actor?.name,
      })),
    ...lead.activities.map((a) => ({
      at: a.createdAt,
      title: ACTIVITY_OUTCOME_LABEL[a.outcome] ?? a.outcome,
      detail: a.note,
      who: a.author.name,
    })),
    ...lead.demos.flatMap((d) => {
      const out: Item[] = [
        { at: d.createdAt, title: `Demo booked: ${d.subject.name} with ${d.mentor.user.name}`, who: d.bookedBy?.name },
      ];
      if (d.completedAt) out.push({ at: d.completedAt, title: `Demo completed: ${d.subject.name}` });
      return out;
    }),
    ...(lead.ebookDownloadedAt ? [{ at: lead.ebookDownloadedAt, title: "E-book downloaded" }] : []),
    ...(lead.assignedAt && lead.assignedCounselor
      ? [{ at: lead.assignedAt, title: `Assigned to ${lead.assignedCounselor.name}` }]
      : []),
    ...(lead.convertedAt ? [{ at: lead.convertedAt, title: "Converted to student" }] : []),
    ...(lead.transferredAt ? [{ at: lead.transferredAt, title: "Sent to Teacher Leads" }] : []),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <ol className="relative flex flex-col gap-4 border-l border-border pl-4">
      {items.map((item, i) => (
        <li key={`${item.at}-${i}`} className="relative">
          <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-lime" aria-hidden />
          <div className="text-sm font-medium text-ink">{item.title}</div>
          {item.detail ? <p className="line-clamp-3 text-xs text-muted">{item.detail}</p> : null}
          <div className="text-[11px] text-muted-2">
            {formatDate(item.at, true)}
            {item.who ? ` · ${item.who}` : ""}
          </div>
        </li>
      ))}
    </ol>
  );
}

