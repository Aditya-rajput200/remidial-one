"use client";

import { useState } from "react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { dateTime, StatusPill } from "@/components/billing/format";
import { Card, Td, Th } from "@/components/billing/admin/ui";
import { toast, toastError } from "@/lib/toast";

type Reminder = { id: string; kind: string; channel: string; status: string; attempts: number; lastError: string | null; subject: string | null; recipientName: string; sentAt: string | null; createdAt: string };

const KIND: Record<string, string> = {
  LOW_CREDIT: "Few classes left",
  LOW_CREDIT_URGENT: "1 class left",
  PACKAGE_EXHAUSTED: "Classes used up",
  RENEWAL_UPCOMING: "Renewal coming up",
  RENEWAL_DUE_TODAY: "Renewal due today",
  RENEWAL_OVERDUE: "Renewal overdue",
  PAYMENT_DUE_SOON: "Payment due soon",
  PAYMENT_DUE_TODAY: "Payment due today",
  PAYMENT_OVERDUE: "Payment overdue",
};

export function RemindersTab({ canManage }: { canManage: boolean }) {
  const [status, setStatus] = useState("");
  const { data, error, refresh } = useApi<{ reminders: Reminder[] }>(`/api/admin/billing/reminders${status ? `?status=${status}` : ""}`);
  const [busy, setBusy] = useState<string | null>(null);

  async function act(action: "test" | "run" | "retry") {
    setBusy(action);
    try {
      const r = await fetchJson<Record<string, unknown>>("/api/admin/billing/reminders", { method: "POST", body: JSON.stringify({ action }) });
      if (action === "test") toast.success((r as { ok?: boolean }).ok ? "Test email sent to you" : "Email isn't configured (RESEND_API_KEY) — nothing was sent");
      else toast.success(action === "run" ? "Reminder run finished" : "Retry finished");
      await refresh();
    } catch (e) {
      toastError(e, "Failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Sent automatically every day (Asia/Kolkata): low credits at 5 / 2 / 1 / 0, weekly plans 1 day before and on the due date, monthly plans 5 and 2 days before and on the day,
        then overdue follow-ups. Each reminder is sent once per channel and recipient. Change timings in Settings. WhatsApp needs a provider and consent before it can be enabled.
      </p>
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary-outline" disabled={!!busy} onClick={() => act("test")}>Send me a test</Button>
          <Button size="sm" variant="secondary-outline" disabled={!!busy} onClick={() => act("run")}>Run now</Button>
          <Button size="sm" variant="secondary-outline" disabled={!!busy} onClick={() => act("retry")}>Retry failed</Button>
        </div>
      ) : null}
      <Card
        title="Delivery log"
        actions={
          <select className="h-9 rounded-full border border-border px-3 text-sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
            <option value="">All</option>
            <option value="SENT">Sent</option>
            <option value="FAILED">Failed</option>
            <option value="PENDING">Pending</option>
            <option value="SKIPPED">Skipped</option>
          </select>
        }
      >
        {error ? <p className="text-sm text-error">{error}</p> : null}
        {!data ? <SkeletonTable rows={4} cols={5} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr><Th>When</Th><Th>Reminder</Th><Th>To</Th><Th>Channel</Th><Th>Status</Th><Th>Attempts</Th></tr></thead>
              <tbody className="divide-y divide-border">
                {data.reminders.map((r) => (
                  <tr key={r.id}>
                    <Td className="whitespace-nowrap text-muted">{dateTime(r.sentAt ?? r.createdAt)}</Td>
                    <Td><div>{KIND[r.kind] ?? r.kind}</div><div className="text-xs text-muted">{r.subject}</div></Td>
                    <Td>{r.recipientName}</Td>
                    <Td className="text-muted">{r.channel === "IN_APP" ? "In-app" : "Email"}</Td>
                    <Td><StatusPill status={r.status} />{r.lastError ? <div className="text-xs text-error">{r.lastError}</div> : null}</Td>
                    <Td>{r.attempts}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.reminders.length === 0 ? <p className="py-4 text-center text-sm text-muted-2">No reminders sent yet.</p> : null}
          </div>
        )}
      </Card>
    </div>
  );
}
