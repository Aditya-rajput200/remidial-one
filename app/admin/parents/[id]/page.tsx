"use client";

import { use, useState } from "react";
import Link from "next/link";
import { UsersRound } from "lucide-react";
import { useApi, fetchJson } from "@/lib/client/apiCache";
import { AdminBreadcrumbs } from "@/components/admin/AdminBreadcrumbs";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonDetailHeader } from "@/components/dashboard/DashboardSkeletons";
import { DetailSection, Facts, formatDate, formatMoney } from "@/components/admin/leads/LeadUi";
import { classLabel } from "@/lib/matching/classes";
import { toast, toastError } from "@/lib/toast";

type Detail = {
  parent: {
    id: string;
    phone: string | null;
    whatsapp: string | null;
    city: string | null;
    country: string | null;
    communicationPreference: string | null;
    createdAt: string;
    user: { id: string; name: string; email: string; status: string };
    children: {
      id: string;
      status: string;
      createdAt: string;
      student: {
        id: string;
        grade: string | null;
        board: string | null;
        user: { name: string; status: string };
        requirements: { subject: { name: string }; assignedMentor: { user: { name: string } } | null }[];
      };
    }[];
  };
  payments: { id: string; amountMinor: number; currency: string; status: string; createdAt: string; studentPackage: { name: string; student: { user: { name: string } } } }[] | null;
  notifications: { id: string; type: string; title: string; createdAt: string; readAt: string | null }[];
  queries: { id: string; queryNumber: number; category: string; status: string; createdAt: string }[];
  can: { payments: boolean; edit: boolean };
};

export default function AdminParentDetailPage(props: PageProps<"/admin/parents/[id]">) {
  const { id } = use(props.params);
  const { data, error, refresh } = useApi<Detail>(`/api/admin/parents/${id}`);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ phone: "", whatsapp: "", city: "", country: "", communicationPreference: "" });

  if (error && !data) return <EmptyState icon={UsersRound} title="Parent not found" description={error} />;
  if (!data) return <SkeletonDetailHeader />;
  const { parent } = data;

  async function save() {
    try {
      await fetchJson(`/api/admin/parents/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          phone: form.phone.trim() || null,
          whatsapp: form.whatsapp.trim() || null,
          city: form.city.trim() || null,
          country: form.country.trim() || null,
          communicationPreference: form.communicationPreference || null,
        }),
      });
      toast.success("Parent updated");
      setEditing(false);
      await refresh();
    } catch (e) {
      toastError(e, "Could not save.");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <AdminBreadcrumbs items={[{ name: "Parents", path: "/admin/parents" }, { name: parent.user.name, path: `/admin/parents/${parent.id}` }]} />
      <header className="rounded-2xl border border-border bg-white p-5 sm:p-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{parent.user.name}</h1>
        <p className="text-sm text-muted">P-{parent.id.slice(-6).toUpperCase()} · {parent.user.email}</p>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <DetailSection
          title="Profile"
          action={
            data.can.edit && !editing ? (
              <Button
                size="sm"
                variant="secondary-outline"
                onClick={() => {
                  setForm({
                    phone: parent.phone ?? "",
                    whatsapp: parent.whatsapp ?? "",
                    city: parent.city ?? "",
                    country: parent.country ?? "",
                    communicationPreference: parent.communicationPreference ?? "",
                  });
                  setEditing(true);
                }}
              >
                Edit
              </Button>
            ) : null
          }
        >
          {editing ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} aria-label="Phone" className="h-10" />
              <Input placeholder="WhatsApp" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} aria-label="WhatsApp" className="h-10" />
              <Input placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} aria-label="City" className="h-10" />
              <Input placeholder="Country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} aria-label="Country" className="h-10" />
              <select aria-label="Communication preference" className="h-10 rounded-xl border border-border bg-white px-3 text-sm" value={form.communicationPreference} onChange={(e) => setForm({ ...form, communicationPreference: e.target.value })}>
                <option value="">No preference</option>
                <option value="CALL">Phone call</option>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="EMAIL">Email</option>
              </select>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
                <Button size="sm" variant="primary-black" onClick={save}>Save</Button>
              </div>
            </div>
          ) : (
            <Facts
              items={[
                { label: "Phone", value: parent.phone ?? "—" },
                { label: "WhatsApp", value: parent.whatsapp ?? "—" },
                { label: "Email", value: parent.user.email },
                { label: "Communication preference", value: parent.communicationPreference?.toLowerCase() ?? "—" },
                { label: "Location", value: [parent.city, parent.country].filter(Boolean).join(", ") || "—" },
                { label: "Account", value: parent.user.status === "ACTIVE" ? "Active" : "Password not set yet" },
              ]}
            />
          )}
        </DetailSection>

        <DetailSection title={`Children (${parent.children.length})`}>
          <ul className="flex flex-col gap-3">
            {parent.children.map((c) => (
              <li key={c.id} className="rounded-xl border border-border p-3">
                <Link href={`/admin/students/${c.student.id}`} className="font-medium text-ink hover:underline">{c.student.user.name}</Link>
                <span className="text-xs text-muted"> · {classLabel(c.student.grade)}{c.student.board ? ` · ${c.student.board}` : ""}{c.status !== "APPROVED" ? ` · link ${c.status.toLowerCase()}` : ""}</span>
                <div className="mt-1 text-xs text-muted">
                  {c.student.requirements.map((r) => `${r.subject.name} (${r.assignedMentor?.user.name ?? "no teacher"})`).join(" · ") || "No active subjects"}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">To link another child, open that student&apos;s record and add this parent&apos;s email under Parents.</p>
        </DetailSection>

        {data.can.payments ? (
          <DetailSection title="Payments">
            {!data.payments || data.payments.length === 0 ? (
              <p className="text-sm text-muted-2">No payments from this parent.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border text-sm">
                {data.payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2 py-2">
                    <span>
                      <span className="text-ink">{p.studentPackage.name}</span>
                      <span className="block text-xs text-muted">{p.studentPackage.student.user.name} · {formatDate(p.createdAt)}</span>
                    </span>
                    <span className="text-right">
                      <span className="block text-ink">{formatMoney(p.amountMinor, p.currency)}</span>
                      <span className="text-xs text-muted">{p.status.toLowerCase()}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>
        ) : null}

        <DetailSection title="Communication history">
          {data.notifications.length === 0 && data.queries.length === 0 ? (
            <p className="text-sm text-muted-2">Nothing yet.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {data.queries.map((q) => (
                <li key={q.id} className="text-ink">
                  Query Q-{String(q.queryNumber).padStart(4, "0")} ({q.category.toLowerCase().replace(/_/g, " ")}) — {q.status.toLowerCase().replace("_", " ")}
                  <span className="block text-xs text-muted">{formatDate(q.createdAt, true)}</span>
                </li>
              ))}
              {data.notifications.map((n) => (
                <li key={n.id} className="text-ink">
                  {n.title}
                  <span className="block text-xs text-muted">{formatDate(n.createdAt, true)} · {n.readAt ? "read" : "unread"}</span>
                </li>
              ))}
            </ul>
          )}
        </DetailSection>
      </div>
    </div>
  );
}
