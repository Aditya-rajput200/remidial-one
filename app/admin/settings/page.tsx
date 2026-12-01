"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { BellRing, Mail, Plus, Send, Settings, X } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { cn } from "@/lib/cn";
import { toast, toastError } from "@/lib/toast";
import {
  MAX_OWNER_ALERT_RECIPIENTS,
  OWNER_ALERT_EVENTS,
  type OwnerAlertEvent,
} from "@/lib/notifications/ownerAlertEvents";

type AlertSettingsResponse = {
  recipients: string[];
  events: Record<OwnerAlertEvent, boolean>;
  storageReady: boolean;
  saved: boolean;
  emailConfigured: boolean;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AdminSettingsPage() {
  const perms = usePermissions();
  const canManage = perms.can("settings.manage");
  const { data, mutate } = useApi<AlertSettingsResponse>(canManage ? "/api/admin/settings/alerts" : null);

  if (perms.loaded && !canManage) {
    return (
      <EmptyState
        icon={Settings}
        title="No access"
        description="Only the owner (Super Admin) can change platform settings. Ask them to grant you “settings.manage” if you need it."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        description="Choose who gets an email when new leads, teacher leads and other important events come in."
      />
      {!data ? (
        <SkeletonTable rows={4} cols={2} />
      ) : (
        // Keyed on the saved data so a save/refresh re-seeds the form cleanly.
        <OwnerAlertsForm key={JSON.stringify([data.recipients, data.events])} initial={data} onSaved={mutate} />
      )}
    </div>
  );
}

function OwnerAlertsForm({
  initial,
  onSaved,
}: {
  initial: AlertSettingsResponse;
  onSaved: (next: AlertSettingsResponse) => void;
}) {
  const [recipients, setRecipients] = useState<string[]>(initial.recipients);
  const [events, setEvents] = useState<Record<OwnerAlertEvent, boolean>>(initial.events);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const dirty =
    JSON.stringify(recipients) !== JSON.stringify(initial.recipients) ||
    JSON.stringify(events) !== JSON.stringify(initial.events);

  function addRecipient(e?: FormEvent) {
    e?.preventDefault();
    const parts = draft
      .split(/[,;\s]+/)
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    if (parts.length === 0) return;
    const bad = parts.find((p) => !EMAIL_RE.test(p));
    if (bad) {
      setDraftError(`“${bad}” isn't a valid email address.`);
      return;
    }
    const next = [...new Set([...recipients, ...parts])];
    if (next.length > MAX_OWNER_ALERT_RECIPIENTS) {
      setDraftError(`You can add up to ${MAX_OWNER_ALERT_RECIPIENTS} addresses.`);
      return;
    }
    setRecipients(next);
    setDraft("");
    setDraftError("");
  }

  async function save() {
    // Don't silently drop an address still sitting in the input.
    if (draft.trim()) {
      setDraftError("Click “Add” (or press Enter) to add this address first.");
      return;
    }
    setSaving(true);
    try {
      const saved = await fetchJson<AlertSettingsResponse>("/api/admin/settings/alerts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipients, events }),
      });
      onSaved(saved);
      toast.success(
        saved.recipients.length === 0 ? "Saved — alert emails are off (no recipients)" : "Notification settings saved",
      );
    } catch (error) {
      toastError(error, "Couldn't save the settings.");
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    if (recipients.length === 0) {
      toast.error("Add at least one email address first.");
      return;
    }
    setTesting(true);
    try {
      const res = await fetchJson<{ sent: number }>("/api/admin/settings/alerts/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipients }),
      });
      toast.success(`Test email sent to ${res.sent} address${res.sent === 1 ? "" : "es"}`, {
        description: "Check the inbox (and spam folder).",
      });
    } catch (error) {
      toastError(error, "Couldn't send the test email.");
    } finally {
      setTesting(false);
    }
  }

  const enabledCount = OWNER_ALERT_EVENTS.filter((e) => events[e.key]).length;

  return (
    <div className="flex flex-col gap-5">
      {!initial.storageReady ? (
        <Notice tone="warn">
          Settings storage isn&apos;t set up on the database yet, so changes can&apos;t be saved. Deploy migration{" "}
          <code className="rounded bg-white/70 px-1">20261201180000_app_settings</code> (<code>npx prisma migrate deploy</code>).
          Until then, alerts go to the default address shown below.
        </Notice>
      ) : null}
      {!initial.emailConfigured ? (
        <Notice tone="warn">
          Email sending isn&apos;t configured on this server (<code>RESEND_API_KEY</code> is not set), so no alert emails will
          actually go out. In-app notifications and live dashboard updates still work.
        </Notice>
      ) : null}
      {initial.storageReady && !initial.saved ? (
        <Notice tone="info">
          Not customised yet: alerts currently go to the default address. Save this page to take over.
        </Notice>
      ) : null}

      <section className="rounded-3xl border border-border bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lime-soft">
            <Mail className="h-5 w-5 text-ink" aria-hidden />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink">Owner alert emails</h2>
            <p className="text-sm text-muted">
              Everyone listed here gets an email the moment something you switch on below happens. Up to{" "}
              {MAX_OWNER_ALERT_RECIPIENTS} addresses.
            </p>
          </div>
        </div>

        <ul className="mb-3 flex flex-wrap gap-2">
          {recipients.length === 0 ? (
            <li className="text-sm text-muted-2">No recipients, so alert emails are off.</li>
          ) : (
            recipients.map((r) => (
              <li
                key={r}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-1 pl-3 pr-1 text-sm text-ink"
              >
                {r}
                <button
                  type="button"
                  onClick={() => setRecipients(recipients.filter((x) => x !== r))}
                  aria-label={`Remove ${r}`}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-white hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))
          )}
        </ul>

        <form onSubmit={addRecipient} className="flex flex-col gap-2 sm:flex-row">
          <Input
            type="text"
            inputMode="email"
            placeholder="owner@example.com"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (draftError) setDraftError("");
            }}
            aria-label="Email address to add"
            aria-invalid={Boolean(draftError)}
            className="sm:max-w-sm"
          />
          <Button type="submit" variant="secondary-outline" size="sm" className="gap-1.5 sm:h-auto">
            <Plus className="h-4 w-4" aria-hidden /> Add
          </Button>
        </form>
        {draftError ? <p className="mt-1.5 text-xs text-error">{draftError}</p> : null}
      </section>

      <section className="rounded-3xl border border-border bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lime-soft">
            <BellRing className="h-5 w-5 text-ink" aria-hidden />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink">What to email about</h2>
            <p className="text-sm text-muted">
              {enabledCount} of {OWNER_ALERT_EVENTS.length} on. Staff still see every event in their notification bell, and
              dashboards update live.
            </p>
          </div>
        </div>
        <ul className="flex flex-col divide-y divide-border">
          {OWNER_ALERT_EVENTS.map((e) => (
            <li key={e.key} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{e.label}</p>
                <p className="text-xs text-muted">{e.description}</p>
              </div>
              <Toggle
                checked={events[e.key]}
                label={e.label}
                onChange={(on) => setEvents({ ...events, [e.key]: on })}
              />
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={saving || !initial.storageReady || !dirty}>
          {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
        </Button>
        <Button
          type="button"
          variant="secondary-outline"
          onClick={sendTest}
          disabled={testing || recipients.length === 0}
          className="gap-1.5"
        >
          <Send className="h-4 w-4" aria-hidden /> {testing ? "Sending…" : "Send test email"}
        </Button>
        {dirty ? <span className="text-xs text-muted">You have unsaved changes.</span> : null}
      </div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
        checked ? "bg-ink" : "bg-border-strong",
      )}
    >
      <span
        className={cn(
          "inline-block h-5 w-5 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-5.5" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

function Notice({ tone, children }: { tone: "warn" | "info"; children: ReactNode }) {
  return (
    <p
      className={cn(
        "rounded-2xl border px-4 py-3 text-sm",
        tone === "warn" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-border bg-surface text-muted",
      )}
    >
      {children}
    </p>
  );
}
