"use client";

import { useState } from "react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { SkeletonTable } from "@/components/dashboard/DashboardSkeletons";
import { Button } from "@/components/ui/Button";
import { dateTime, inr, shortDate } from "@/components/billing/format";
import { Card, Field, inputCls, Td, Th } from "@/components/billing/admin/ui";
import { toast, toastError, confirmToast } from "@/lib/toast";

type Share = { id: string; mentorId: string | null; mentorName: string | null; teacherCode: string | null; teacherShareBps: number; effectiveFrom: string; reason: string; createdAt: string };
type Teacher = { id: string; code: string | null; name: string };
type Earning = { mentorId: string; teacherCode: string | null; name: string; entries: number; revenueMinor: number; teacherMinor: number; platformMinor: number };

export function RevenueShareTab({ canEdit }: { canEdit: boolean }) {
  const { data, refresh } = useApi<{ shares: Share[]; teachers: Teacher[] }>("/api/admin/billing/revenue-share");
  const { data: earnings } = useApi<{ teachers: Earning[] }>("/api/admin/billing/earnings");
  const [mentorId, setMentorId] = useState("");
  const [pct, setPct] = useState("70");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function add() {
    const bps = Math.round(Number(pct) * 100);
    if (!(await confirmToast(`Set ${mentorId ? "this teacher's" : "the default"} share to ${pct}% from now on? Classes already taught keep their old share.`, { confirmLabel: "Save" }))) return;
    setBusy(true);
    try {
      await fetchJson("/api/admin/billing/revenue-share", { method: "POST", body: JSON.stringify({ mentorId: mentorId || null, teacherShareBps: bps, effectiveFrom: new Date().toISOString(), reason }) });
      toast.success("Revenue share recorded");
      setReason("");
      await refresh();
    } catch (error) {
      toastError(error, "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Teachers earn their share of each delivered class&apos;s revenue (default 70%, platform 30%). Changes are versioned and apply from now on only — every earning keeps the
        share it was calculated with. Gateway fees are platform costs and never reduce the teacher&apos;s share.
      </p>
      {canEdit ? (
        <Card title="Change a share">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Field label="Applies to">
              <select className={inputCls} value={mentorId} onChange={(e) => setMentorId(e.target.value)}>
                <option value="">Platform default (all teachers)</option>
                {data?.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}{t.code ? ` (${t.code})` : ""}</option>)}
              </select>
            </Field>
            <Field label="Teacher share %"><input className={inputCls} value={pct} onChange={(e) => setPct(e.target.value)} inputMode="decimal" /></Field>
            <Field label="Reason / contract reference" className="col-span-2"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          </div>
          <Button className="mt-3" size="sm" variant="primary-black" disabled={busy || reason.trim().length < 3 || !(Number(pct) >= 0 && Number(pct) <= 100)} onClick={add}>Save from today</Button>
        </Card>
      ) : null}

      <Card title="Share history">
        {!data ? <SkeletonTable rows={3} cols={4} /> : (
          <table className="w-full text-sm">
            <thead><tr><Th>Applies to</Th><Th>Teacher share</Th><Th>Effective from</Th><Th>Reason</Th><Th>Recorded</Th></tr></thead>
            <tbody className="divide-y divide-border">
              {data.shares.map((s) => (
                <tr key={s.id}>
                  <Td>{s.mentorName ? `${s.mentorName}${s.teacherCode ? ` (${s.teacherCode})` : ""}` : "Platform default"}</Td>
                  <Td className="font-semibold">{s.teacherShareBps / 100}% <span className="font-normal text-muted">/ {100 - s.teacherShareBps / 100}% platform</span></Td>
                  <Td>{shortDate(s.effectiveFrom)}</Td>
                  <Td className="text-muted">{s.reason}</Td>
                  <Td className="text-muted">{dateTime(s.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {earnings ? (
        <Card title="Teacher earnings to date">
          <p className="mb-2 text-xs text-muted">Recognised from delivered classes. Payouts are raised and settled in Business &amp; Finance.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead><tr><Th>Teacher</Th><Th right>Entries</Th><Th right>Class revenue</Th><Th right>Teacher</Th><Th right>Platform</Th></tr></thead>
              <tbody className="divide-y divide-border">
                {earnings.teachers.map((t) => (
                  <tr key={t.mentorId}>
                    <Td>{t.name}{t.teacherCode ? <span className="text-muted"> · {t.teacherCode}</span> : null}</Td>
                    <Td right>{t.entries}</Td>
                    <Td right>{inr(t.revenueMinor)}</Td>
                    <Td right className="font-semibold">{inr(t.teacherMinor)}</Td>
                    <Td right>{inr(t.platformMinor)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {earnings.teachers.length === 0 ? <p className="py-4 text-center text-sm text-muted-2">No earnings recorded yet.</p> : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
