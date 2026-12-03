"use client";

import { useRef, useState } from "react";
import { FileText, Paperclip, Plus, RefreshCcw, Search } from "lucide-react";
import { useApi, invalidateApi, useDebouncedValue } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { useUrlState } from "@/lib/client/useUrlState";
import { confirmToast, fetchWithToast, toast } from "@/lib/toast";
import { monthKeyOf, monthLabel } from "@/lib/finance/periods";
import type { expenseAnalytics, listCategories, listExpenses } from "@/lib/finance/expenses";
import type { listDepartments } from "@/lib/finance/team";
import type { listCampaigns } from "@/lib/finance/marketingService";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { Badge, DataTable, Drawer, Empty, ErrorCard, Field, fmtDate, fmtValue, GhostButton, KpiCard, MoneyInput, PageSkeleton, Panel, PrimaryButton, Segmented, SelectInput, TextArea, TextInput } from "@/components/admin/finance/ui";

type Expenses = Awaited<ReturnType<typeof listExpenses>>;
type Expense = Expenses["rows"][number];
type Category = Awaited<ReturnType<typeof listCategories>>[number];
type Department = Awaited<ReturnType<typeof listDepartments>>[number];
type Campaign = Awaited<ReturnType<typeof listCampaigns>>[number];
type Analytics = Awaited<ReturnType<typeof expenseAnalytics>>;

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const today = () => new Date().toISOString().slice(0, 10);

const BLANK = {
  title: "",
  categoryId: "",
  departmentId: "",
  campaignId: "",
  vendor: "",
  amountMinor: null as number | null,
  taxMinor: 0 as number | null,
  expenseDate: today(),
  dueDate: "",
  paidDate: "",
  paidMinor: 0 as number | null,
  paymentMethod: "",
  costBehaviour: "VARIABLE",
  recurrence: "NONE",
  recurrenceEndsAt: "",
  isPlanned: false,
  attachmentUrl: "",
  description: "",
  reason: "",
};

function ExpenseDrawer({ open, expense, onClose, categories, departments, campaigns }: { open: boolean; expense: Expense | null; onClose: () => void; categories: Category[]; departments: Department[]; campaigns: Campaign[] }) {
  const [form, setForm] = useState(BLANK);
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const key = open ? (expense?.id ?? null) : undefined;
  if (key !== seen) {
    setSeen(key);
    if (open)
      setForm(
        expense
          ? {
              title: expense.title,
              categoryId: expense.categoryId,
              departmentId: expense.departmentId ?? "",
              campaignId: expense.campaignId ?? "",
              vendor: expense.vendor ?? "",
              amountMinor: expense.amountMinor,
              taxMinor: expense.taxMinor,
              expenseDate: expense.expenseDate,
              dueDate: expense.dueDate ?? "",
              paidDate: expense.paidDate ?? "",
              paidMinor: expense.paidMinor,
              paymentMethod: expense.paymentMethod ?? "",
              costBehaviour: expense.costBehaviour,
              recurrence: expense.recurrence,
              recurrenceEndsAt: expense.recurrenceEndsAt ?? "",
              isPlanned: expense.isPlanned,
              attachmentUrl: expense.attachmentUrl ?? "",
              description: expense.description ?? "",
              reason: "",
            }
          : { ...BLANK, expenseDate: today() },
      );
  }
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const up = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const usable = categories.filter((c) => c.systemKey !== "SALARIES" && (c.isActive || c.id === form.categoryId));
  const cat = categories.find((c) => c.id === form.categoryId);
  const editingMoney = expense && (form.amountMinor !== expense.amountMinor || form.taxMinor !== expense.taxMinor || form.expenseDate !== expense.expenseDate);

  const upload = async (f: File) => {
    setUploading(true);
    const body = new FormData();
    body.set("file", f);
    const res = await fetchWithToast("/api/admin/finance/uploads", { method: "POST", body }, { error: "Upload failed" });
    setUploading(false);
    if (res) up({ attachmentUrl: ((await res.json()) as { url: string }).url });
  };
  const submit = async () => {
    setBusy(true);
    const body = {
      ...form,
      departmentId: form.departmentId || null,
      campaignId: form.campaignId || null,
      dueDate: form.dueDate || null,
      paidDate: form.paidDate || null,
      recurrenceEndsAt: form.recurrenceEndsAt || null,
      attachmentUrl: form.attachmentUrl || null,
      taxMinor: form.taxMinor ?? 0,
      paidMinor: form.paidMinor ?? 0,
      reason: form.reason || null,
    };
    const res = await fetchWithToast(expense ? `/api/admin/finance/expenses/${expense.id}` : "/api/admin/finance/expenses", json(expense ? "PATCH" : "POST", body), {
      error: "Couldn't save the expense",
      success: expense ? "Expense updated" : form.isPlanned ? "Planned expense added" : "Expense recorded",
    });
    setBusy(false);
    if (res) {
      invalidateApi("/api/admin/finance");
      onClose();
    }
  };
  const voidIt = async () => {
    if (!expense) return;
    const reason = form.reason.trim();
    if (reason.length < 5) {
      toast.error("Write the reason for voiding in the “Reason” box first.");
      return;
    }
    if (!(await confirmToast(`Void ${expense.number}?`, { description: "It stays in the register for the audit trail but leaves every total.", destructive: true, confirmLabel: "Void" }))) return;
    const res = await fetchWithToast(`/api/admin/finance/expenses/${expense.id}`, json("PATCH", { void: { reason } }), { error: "Couldn't void the expense", success: "Expense voided" });
    if (res) {
      invalidateApi("/api/admin/finance");
      onClose();
    }
  };
  const total = (form.amountMinor ?? 0) + (form.taxMinor ?? 0);
  return (
    <Drawer
      wide
      open={open}
      onClose={onClose}
      title={expense ? `${expense.number} · ${expense.title}` : "Record an expense"}
      description={expense?.status === "VOID" ? `Void: ${expense.voidReason}` : "Posted expenses are never deleted — void them with a reason."}
      footer={
        expense?.status === "VOID" ? undefined : (
          <>
            {expense ? <GhostButton onClick={voidIt} className="mr-auto text-error hover:border-error/40">Void</GhostButton> : null}
            <GhostButton onClick={onClose}>Cancel</GhostButton>
            <PrimaryButton busy={busy} disabled={!form.title.trim() || !form.categoryId || !form.amountMinor || Boolean(editingMoney && form.reason.trim().length < 3)} onClick={submit}>
              {expense ? "Save changes" : "Save expense"}
            </PrimaryButton>
          </>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2"><TextInput value={form.title} onChange={(e) => up({ title: e.target.value })} maxLength={160} placeholder="e.g. Google Ads — December" /></Field>
        <Field label="Category" hint={cat?.systemKey === "GATEWAY" ? "Razorpay fees on payments are already counted automatically — add only fees not on payment records." : "Salaries go through Payroll, not here."}>
          <SelectInput value={form.categoryId} onChange={(e) => up({ categoryId: e.target.value })} options={[{ value: "", label: "Choose a category" }, ...usable.map((c) => ({ value: c.id, label: c.name }))]} />
        </Field>
        <Field label="Department"><SelectInput value={form.departmentId} onChange={(e) => up({ departmentId: e.target.value })} options={[{ value: "", label: "None" }, ...departments.filter((d) => d.isActive || d.id === form.departmentId).map((d) => ({ value: d.id, label: d.name }))]} /></Field>
        {cat?.budgetGroup === "MARKETING" ? (
          <Field label="Campaign" hint="Linking spend to a campaign powers CPL, CAC and ROI." className="sm:col-span-2">
            <SelectInput value={form.campaignId} onChange={(e) => up({ campaignId: e.target.value })} options={[{ value: "", label: "Not linked to a campaign" }, ...campaigns.map((c) => ({ value: c.id, label: c.name }))]} />
          </Field>
        ) : null}
        <Field label="Vendor / payee"><TextInput value={form.vendor} onChange={(e) => up({ vendor: e.target.value })} maxLength={120} /></Field>
        <Field label="Expense date"><TextInput type="date" value={form.expenseDate} onChange={(e) => up({ expenseDate: e.target.value })} /></Field>
        <Field label="Amount (excl. tax)"><MoneyInput value={form.amountMinor} onChange={(v) => up({ amountMinor: v })} /></Field>
        <Field label="Tax (GST)" hint={`Total ${fmtValue(total, "money", { exact: true })}`}><MoneyInput value={form.taxMinor} onChange={(v) => up({ taxMinor: v })} /></Field>
        <Field label="Amount paid"><MoneyInput value={form.paidMinor} onChange={(v) => up({ paidMinor: v })} /></Field>
        <Field label="Paid on"><TextInput type="date" value={form.paidDate} onChange={(e) => up({ paidDate: e.target.value })} /></Field>
        <Field label="Due date"><TextInput type="date" value={form.dueDate} onChange={(e) => up({ dueDate: e.target.value })} /></Field>
        <Field label="Payment method"><TextInput value={form.paymentMethod} onChange={(e) => up({ paymentMethod: e.target.value })} maxLength={60} placeholder="UPI, card, bank…" /></Field>
        <Field label="Cost type"><SelectInput value={form.costBehaviour} onChange={(e) => up({ costBehaviour: e.target.value })} options={[{ value: "VARIABLE", label: "Variable" }, { value: "FIXED", label: "Fixed" }]} /></Field>
        <Field label="Repeats" hint={form.recurrence !== "NONE" ? "A copy is posted automatically each period (never twice)." : undefined}>
          <SelectInput disabled={Boolean(expense?.recurringTemplateId)} value={form.recurrence} onChange={(e) => up({ recurrence: e.target.value })} options={[{ value: "NONE", label: "One-time" }, { value: "MONTHLY", label: "Monthly" }, { value: "ANNUAL", label: "Yearly" }]} />
        </Field>
        {form.recurrence !== "NONE" ? <Field label="Repeat until (optional)"><TextInput type="date" value={form.recurrenceEndsAt} onChange={(e) => up({ recurrenceEndsAt: e.target.value })} /></Field> : null}
        <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
          <input type="checkbox" checked={form.isPlanned} onChange={(e) => up({ isPlanned: e.target.checked })} className="h-4 w-4 accent-[var(--color-lime)]" />
          Planned (not yet incurred) — excluded from actual expenses and profit
        </label>
        <Field label="Receipt / invoice" className="sm:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <input ref={file} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <GhostButton type="button" onClick={() => file.current?.click()} disabled={uploading}>
              <Paperclip className="h-4 w-4" aria-hidden /> {uploading ? "Uploading…" : form.attachmentUrl ? "Replace file" : "Attach file"}
            </GhostButton>
            {form.attachmentUrl ? (
              <a href={form.attachmentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-lime-deep hover:underline">
                <FileText className="h-4 w-4" aria-hidden /> View attachment
              </a>
            ) : <span className="text-xs text-muted-2">PDF or image, up to 10 MB</span>}
          </div>
        </Field>
        <Field label="Description" className="sm:col-span-2"><TextArea value={form.description} onChange={(e) => up({ description: e.target.value })} maxLength={1000} /></Field>
        {expense ? (
          <Field label="Reason for this change" hint="Required when the amount or date changes, and to void. Kept in the audit log." className="sm:col-span-2">
            <TextInput value={form.reason} onChange={(e) => up({ reason: e.target.value })} maxLength={300} />
          </Field>
        ) : null}
      </div>
    </Drawer>
  );
}

export default function FinanceExpensesPage() {
  const { qs, label } = useRangeQuery();
  const { can } = usePermissions();
  const { get, set } = useUrlState();
  const manage = can("finance.manage");
  const [q, setQ] = useState("");
  const dq = useDebouncedValue(q, 300);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [generating, setGenerating] = useState(false);
  const page = Number(get("page", "1")) || 1;
  const params = new URLSearchParams(qs);
  for (const k of ["categoryId", "departmentId", "payment", "kind", "status"]) if (get(k)) params.set(k, get(k));
  if (dq) params.set("q", dq);
  params.set("page", String(page));
  const { data, error, refresh } = useApi<Expenses>(`/api/admin/finance/expenses?${params}`, { keepPreviousData: true });
  const { data: analytics } = useApi<Analytics>(`/api/admin/finance/expenses/analytics?${qs}`, { keepPreviousData: true });
  const { data: cats } = useApi<{ categories: Category[] }>("/api/admin/finance/expense-categories");
  const { data: depts } = useApi<{ departments: Department[] }>("/api/admin/finance/departments");
  const { data: camps } = useApi<{ campaigns: Campaign[] }>(can("marketing.read") ? "/api/admin/finance/campaigns" : null);
  const categories = cats?.categories ?? [];
  const departments = depts?.departments ?? [];

  const generate = async () => {
    const month = monthKeyOf(new Date());
    setGenerating(true);
    const res = await fetchWithToast("/api/admin/finance/expenses/recurring", json("POST", { month }), { error: "Couldn't post recurring expenses" });
    setGenerating(false);
    if (res) {
      const out = (await res.json()) as { created: number; skippedClosed?: boolean };
      toast.success(out.skippedClosed ? `${monthLabel(month)} is closed — nothing posted.` : out.created ? `${out.created} recurring expense(s) posted for ${monthLabel(month)}` : "Recurring expenses for this month are already posted.");
      invalidateApi("/api/admin/finance");
    }
  };

  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const a = analytics;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {[
          { key: "act", label: "Actual expenses", value: a?.actualMinor ?? null, formula: "Posted, non-planned expenses dated in the range, tax included. Salaries are in Payroll." },
          { key: "paid", label: "Paid", value: a?.paidMinor ?? null, formula: "Amount paid on those expenses." },
          { key: "unpaid", label: `Unpaid (${a?.unpaidCount ?? 0})`, value: a?.unpaidMinor ?? null, formula: "Expense totals not yet fully paid." },
          { key: "plan", label: "Planned", value: a?.plannedMinor ?? null, formula: "Expenses marked planned — not in profit." },
          { key: "rec", label: "Recurring / month", value: a?.recurringMonthlyCommitmentMinor ?? null, formula: "Monthly value of active recurring expenses (yearly ÷ 12)." },
        ].map((k, i) => (
          <KpiCard key={k.key} index={i} kpi={{ ...k, unit: "money", comparison: null, source: "BusinessExpense" }} />
        ))}
      </div>
      <Panel
        title="Expense register"
        description={`${label} · posted totals ${fmtValue(data.sums.amountMinor + data.sums.taxMinor, "money")} (tax ${fmtValue(data.sums.taxMinor, "money")}).`}
        action={
          manage ? (
            <div className="flex gap-2">
              <GhostButton onClick={generate} disabled={generating}><RefreshCcw className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} aria-hidden /> Post recurring</GhostButton>
              <PrimaryButton onClick={() => { setEditing(null); setOpen(true); }}><Plus className="h-4 w-4" aria-hidden /> Add expense</PrimaryButton>
            </div>
          ) : null
        }
      >
        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" aria-hidden />
            <TextInput value={q} onChange={(e) => { setQ(e.target.value); set({ page: null }); }} placeholder="Title or vendor" className="w-52 pl-9" aria-label="Search expenses" />
          </div>
          <SelectInput aria-label="Category" className="w-auto" value={get("categoryId")} onChange={(e) => set({ categoryId: e.target.value })} options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
          <SelectInput aria-label="Department" className="w-auto" value={get("departmentId")} onChange={(e) => set({ departmentId: e.target.value })} options={[{ value: "", label: "All departments" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]} />
          <SelectInput aria-label="Payment" className="w-auto" value={get("payment")} onChange={(e) => set({ payment: e.target.value })} options={[{ value: "", label: "Paid & unpaid" }, { value: "OPEN", label: "Not fully paid" }, { value: "PAID", label: "Paid" }, { value: "UNPAID", label: "Unpaid" }, { value: "PARTIALLY_PAID", label: "Partly paid" }]} />
          <Segmented label="Kind" value={get("kind", "all")} onChange={(v) => set({ kind: v === "all" ? null : v })} options={[{ value: "all", label: "All" }, { value: "actual", label: "Actual" }, { value: "planned", label: "Planned" }, { value: "recurring", label: "Recurring" }]} />
        </div>
        <DataTable
          dense
          rows={data.rows as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.id)}
          onRowClick={manage ? (r) => { setEditing(r as unknown as Expense); setOpen(true); } : undefined}
          columns={[
            { key: "expenseDate", label: "Date", render: (r) => fmtDate(r.expenseDate as string) },
            { key: "title", label: "Expense", render: (r) => <span className={r.status === "VOID" ? "text-muted-2 line-through" : ""}>{r.title as string}{r.attachmentUrl ? <Paperclip className="ml-1 inline h-3 w-3 text-muted-2" aria-label="Has attachment" /> : null}</span> },
            { key: "categoryName", label: "Category" },
            { key: "departmentName", label: "Department" },
            { key: "vendor", label: "Vendor" },
            { key: "totalMinor", label: "Total", unit: "money" },
            { key: "paidMinor", label: "Paid", unit: "money" },
            { key: "paymentStatus", label: "Payment", render: (r) => (r.status === "VOID" ? <Badge>VOID</Badge> : r.isPlanned ? <Badge tone="info">Planned</Badge> : <Badge>{r.paymentStatus as string}</Badge>) },
            { key: "recurrence", label: "Repeats", render: (r) => (r.recurrence !== "NONE" ? String(r.recurrence).toLowerCase() : r.recurringTemplateId ? "auto-posted" : "—") },
          ]}
          empty={<Empty title="No expenses in this range">{manage ? "Record hosting, marketing, software and other costs so profit is accurate." : undefined}</Empty>}
        />
        {pages > 1 ? (
          <div className="mt-4 flex items-center justify-end gap-2 text-sm text-muted">
            <GhostButton className="h-8 px-3 text-xs" disabled={page <= 1} onClick={() => set({ page: page - 1 }, { resetPage: false })}>Previous</GhostButton>
            <span className="tabular-nums">{page} / {pages}</span>
            <GhostButton className="h-8 px-3 text-xs" disabled={page >= pages} onClick={() => set({ page: page + 1 }, { resetPage: false })}>Next</GhostButton>
          </div>
        ) : null}
      </Panel>
      <ExpenseDrawer open={open} expense={editing} onClose={() => setOpen(false)} categories={categories} departments={departments} campaigns={camps?.campaigns ?? []} />
    </div>
  );
}
