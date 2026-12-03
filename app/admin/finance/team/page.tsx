"use client";

import { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { useUrlState } from "@/lib/client/useUrlState";
import { confirmToast, fetchWithToast } from "@/lib/toast";
import { monthKeyOf, monthLabel } from "@/lib/finance/periods";
import type { listDepartments, listEmployees, listPayroll, payrollSummary } from "@/lib/finance/team";
import { Badge, BarList, DataTable, Drawer, Empty, ErrorCard, Field, fmtDate, fmtValue, GhostButton, KpiCard, MoneyInput, PageSkeleton, Panel, PrimaryButton, Segmented, SelectInput, TextArea, TextInput } from "@/components/admin/finance/ui";
import { FIN_VIZ, TrendChart } from "@/components/admin/finance/charts";

type Employee = Awaited<ReturnType<typeof listEmployees>>[number];
type Department = Awaited<ReturnType<typeof listDepartments>>[number];
type Salary = Awaited<ReturnType<typeof listPayroll>>[number];
type Summary = Awaited<ReturnType<typeof payrollSummary>>;

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const today = () => new Date().toISOString().slice(0, 10);

/* ------------------------------------------------------------ employees */

const EMPTY_EMPLOYEE = {
  name: "",
  departmentId: "",
  designation: "",
  email: "",
  phone: "",
  joiningDate: today(),
  exitDate: "",
  status: "ACTIVE",
  salaryType: "MONTHLY_FIXED",
  baseSalaryMinor: null as number | null,
  variableSalaryMinor: null as number | null,
  incentiveNote: "",
  payrollFrequency: "MONTHLY",
  notes: "",
};

function EmployeeDrawer({ employee, open, onClose, departments }: { employee: Employee | null; open: boolean; onClose: () => void; departments: Department[] }) {
  const [form, setForm] = useState(EMPTY_EMPLOYEE);
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined);
  const key = open ? (employee?.id ?? null) : undefined;
  if (key !== loadedFor) {
    setLoadedFor(key);
    if (open)
      setForm(
        employee
          ? {
              name: employee.name,
              departmentId: employee.departmentId ?? "",
              designation: employee.designation ?? "",
              email: employee.email ?? "",
              phone: employee.phone ?? "",
              joiningDate: employee.joiningDate,
              exitDate: employee.exitDate ?? "",
              status: employee.status,
              salaryType: employee.salaryType,
              baseSalaryMinor: employee.baseSalaryMinor,
              variableSalaryMinor: employee.variableSalaryMinor,
              incentiveNote: employee.incentiveNote ?? "",
              payrollFrequency: "MONTHLY",
              notes: employee.notes ?? "",
            }
          : { ...EMPTY_EMPLOYEE, joiningDate: today() },
      );
  }
  const [busy, setBusy] = useState(false);
  const up = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const submit = async () => {
    setBusy(true);
    const body = { ...form, departmentId: form.departmentId || null, exitDate: form.exitDate || null, email: form.email || null };
    const res = await fetchWithToast(employee ? `/api/admin/finance/employees/${employee.id}` : "/api/admin/finance/employees", json(employee ? "PATCH" : "POST", body), {
      error: "Couldn't save the employee",
      success: employee ? "Employee updated" : "Employee added",
    });
    setBusy(false);
    if (res) {
      invalidateApi("/api/admin/finance");
      onClose();
    }
  };
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={employee ? `Edit ${employee.code}` : "Add employee"}
      description="Salary terms are visible only to people with payroll access."
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <PrimaryButton busy={busy} disabled={form.name.trim().length < 2 || !form.joiningDate} onClick={submit}>Save</PrimaryButton>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" className="sm:col-span-2"><TextInput value={form.name} onChange={(e) => up({ name: e.target.value })} maxLength={120} /></Field>
        <Field label="Department"><SelectInput value={form.departmentId} onChange={(e) => up({ departmentId: e.target.value })} options={[{ value: "", label: "Unassigned" }, ...departments.filter((d) => d.isActive || d.id === form.departmentId).map((d) => ({ value: d.id, label: d.name }))]} /></Field>
        <Field label="Designation"><TextInput value={form.designation} onChange={(e) => up({ designation: e.target.value })} maxLength={120} /></Field>
        <Field label="Email"><TextInput type="email" value={form.email} onChange={(e) => up({ email: e.target.value })} /></Field>
        <Field label="Phone"><TextInput value={form.phone} onChange={(e) => up({ phone: e.target.value })} maxLength={30} /></Field>
        <Field label="Joining date"><TextInput type="date" value={form.joiningDate} onChange={(e) => up({ joiningDate: e.target.value })} /></Field>
        <Field label="Exit date" hint="Leave empty while employed"><TextInput type="date" value={form.exitDate} onChange={(e) => up({ exitDate: e.target.value })} /></Field>
        <Field label="Status"><SelectInput value={form.status} onChange={(e) => up({ status: e.target.value })} options={["ACTIVE", "ON_LEAVE", "EXITED"].map((s) => ({ value: s, label: s.replace("_", " ").toLowerCase() }))} /></Field>
        <Field label="Salary type"><SelectInput value={form.salaryType} onChange={(e) => up({ salaryType: e.target.value })} options={[{ value: "MONTHLY_FIXED", label: "Monthly fixed" }, { value: "HOURLY", label: "Hourly" }, { value: "CONTRACT", label: "Contract" }, { value: "COMMISSION_ONLY", label: "Commission only" }]} /></Field>
        <Field label="Base monthly salary"><MoneyInput value={form.baseSalaryMinor} onChange={(v) => up({ baseSalaryMinor: v })} /></Field>
        <Field label="Variable / incentive (monthly)"><MoneyInput value={form.variableSalaryMinor} onChange={(v) => up({ variableSalaryMinor: v })} /></Field>
        <Field label="Incentive structure" className="sm:col-span-2"><TextInput value={form.incentiveNote} onChange={(e) => up({ incentiveNote: e.target.value })} maxLength={300} /></Field>
        <Field label="Notes" className="sm:col-span-2"><TextArea value={form.notes} onChange={(e) => up({ notes: e.target.value })} maxLength={1000} /></Field>
      </div>
    </Drawer>
  );
}

function EmployeesTab({ departments, manage }: { departments: Department[]; manage: boolean }) {
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<Employee | null>(null);
  const [open, setOpen] = useState(false);
  const { data, error } = useApi<{ employees: Employee[] }>(`/api/admin/finance/employees${status ? `?status=${status}` : ""}`, { keepPreviousData: true });
  return (
    <Panel
      title="Employees"
      action={
        <div className="flex gap-2">
          <SelectInput aria-label="Status" className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: "", label: "All" }, { value: "ACTIVE", label: "Active" }, { value: "ON_LEAVE", label: "On leave" }, { value: "EXITED", label: "Exited" }]} />
          {manage ? <PrimaryButton onClick={() => { setEditing(null); setOpen(true); }}><Plus className="h-4 w-4" aria-hidden /> Add employee</PrimaryButton> : null}
        </div>
      }
    >
      {error ? <ErrorCard error={error} /> : null}
      {data ? (
        <DataTable
          rows={data.employees as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.id)}
          onRowClick={manage ? (r) => { setEditing(r as unknown as Employee); setOpen(true); } : undefined}
          columns={[
            { key: "code", label: "ID", className: "font-mono text-xs" },
            { key: "name", label: "Name" },
            { key: "departmentName", label: "Department" },
            { key: "designation", label: "Designation" },
            { key: "joiningDate", label: "Joined", render: (r) => fmtDate(r.joiningDate as string) },
            { key: "salaryType", label: "Type", render: (r) => String(r.salaryType).replace("_", " ").toLowerCase() },
            { key: "baseSalaryMinor", label: "Base / month", unit: "money" },
            { key: "variableSalaryMinor", label: "Variable", unit: "money" },
            { key: "status", label: "Status", render: (r) => <Badge>{r.status as string}</Badge> },
          ]}
          empty={<Empty title="No employees yet">Add your team to track salaries and department costs.</Empty>}
        />
      ) : null}
      <EmployeeDrawer open={open} employee={editing} onClose={() => setOpen(false)} departments={departments} />
    </Panel>
  );
}

/* -------------------------------------------------------------- payroll */

function SalaryDrawer({ record, onClose }: { record: Salary | null; onClose: () => void }) {
  const [mode, setMode] = useState<"pay" | "adjust" | "void">("pay");
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState("Bank transfer");
  const [reference, setReference] = useState("");
  const [incentive, setIncentive] = useState<number | null>(null);
  const [deduction, setDeduction] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  if (record && record.id !== seen) {
    setSeen(record.id);
    setMode(record.pendingMinor > 0 ? "pay" : "adjust");
    setAmount(record.pendingMinor || null);
    setIncentive(record.incentiveMinor);
    setDeduction(record.deductionMinor);
    setReason("");
    setReference("");
  }
  if (!record && seen) setSeen(null);
  const submit = async () => {
    if (!record) return;
    if (mode === "void" && !(await confirmToast("Void this salary record?", { description: "It stays in the audit trail but no longer counts as an expense.", destructive: true, confirmLabel: "Void" }))) return;
    setBusy(true);
    const body = mode === "pay" ? { payment: { amountMinor: amount, date, method, reference: reference || null } } : mode === "adjust" ? { incentiveMinor: incentive ?? 0, deductionMinor: deduction ?? 0, reason } : { void: { reason } };
    const res = await fetchWithToast(`/api/admin/finance/payroll/${record.id}`, json("PATCH", body), { error: "Couldn't update the salary record", success: mode === "pay" ? "Payment recorded" : mode === "void" ? "Record voided" : "Salary updated" });
    setBusy(false);
    if (res) {
      invalidateApi("/api/admin/finance");
      onClose();
    }
  };
  return (
    <Drawer
      open={Boolean(record)}
      onClose={onClose}
      title={record ? `${record.employeeName} · ${monthLabel(record.payrollMonth)}` : ""}
      description={record ? `Payable ${fmtValue(record.payableMinor, "money")} · paid ${fmtValue(record.paidMinor, "money")}` : undefined}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <PrimaryButton busy={busy} disabled={(mode === "pay" && !amount) || (mode !== "pay" && reason.trim().length < 5)} onClick={submit} className={mode === "void" ? "bg-error hover:bg-error/90" : undefined}>
            {mode === "pay" ? "Record payment" : mode === "void" ? "Void record" : "Save changes"}
          </PrimaryButton>
        </>
      }
    >
      {record ? (
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-4 gap-3 rounded-xl bg-surface p-3 text-sm">
            <div><dt className="text-xs text-muted-2">Base{record.proratedDays !== null && record.proratedDays !== record.daysInMonth ? ` (${record.proratedDays}/${record.daysInMonth} days)` : ""}</dt><dd className="font-semibold tabular-nums">{fmtValue(record.baseMinor, "money")}</dd></div>
            <div><dt className="text-xs text-muted-2">Incentive</dt><dd className="font-semibold tabular-nums">{fmtValue(record.incentiveMinor, "money")}</dd></div>
            <div><dt className="text-xs text-muted-2">Deduction</dt><dd className="font-semibold tabular-nums">{fmtValue(record.deductionMinor, "money")}</dd></div>
            <div><dt className="text-xs text-muted-2">Pending</dt><dd className="font-semibold tabular-nums">{fmtValue(record.pendingMinor, "money")}</dd></div>
          </dl>
          <Segmented label="Action" value={mode} onChange={setMode} options={[{ value: "pay", label: "Record payment" }, { value: "adjust", label: "Adjust" }, ...(record.paidMinor === 0 ? [{ value: "void" as const, label: "Void" }] : [])]} />
          {mode === "pay" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount paid"><MoneyInput value={amount} onChange={setAmount} /></Field>
              <Field label="Payment date"><TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label="Method"><TextInput value={method} onChange={(e) => setMethod(e.target.value)} /></Field>
              <Field label="Reference"><TextInput value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
            </div>
          ) : mode === "adjust" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Incentive / bonus"><MoneyInput value={incentive} onChange={setIncentive} /></Field>
              <Field label="Deduction"><MoneyInput value={deduction} onChange={setDeduction} /></Field>
              <Field label="Reason for the change" hint="Required — kept in the audit log" className="sm:col-span-2"><TextArea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
            </div>
          ) : (
            <Field label="Reason for voiding" hint="Required — the record stays visible, marked void"><TextArea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
          )}
        </div>
      ) : null}
    </Drawer>
  );
}

function PayrollTab({ manage }: { manage: boolean }) {
  const { get, set } = useUrlState();
  const month = get("month", monthKeyOf(new Date()));
  const [selected, setSelected] = useState<Salary | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, error, refresh } = useApi<{ month: string; rows: Salary[]; summary: Summary }>(`/api/admin/finance/payroll?month=${month}`, { keepPreviousData: true });
  const generate = async () => {
    setBusy(true);
    const res = await fetchWithToast("/api/admin/finance/payroll/generate", json("POST", { payrollMonth: month }), { error: "Couldn't generate payroll" });
    setBusy(false);
    if (res) {
      const out = (await res.json()) as { created: number; skipped?: number };
      const { toast } = await import("@/lib/toast");
      toast.success(out.created ? `${out.created} salary record(s) created for ${monthLabel(month)}` : "Everyone already has a record for this month — nothing duplicated.");
      invalidateApi("/api/admin/finance");
    }
  };
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const s = data.summary;
  const tiles = [
    { key: "a", label: "Active employees", value: s.activeEmployees, unit: "count" as const, formula: "Employees not marked exited." },
    { key: "c", label: "Monthly commitment", value: s.monthlyCommitmentMinor, unit: "money" as const, formula: "Σ base + variable salary of current employees." },
    { key: "acc", label: `Payroll ${monthLabel(month)}`, value: s.accruedMinor, unit: "money" as const, formula: "Σ payable on this month's salary records (expense, accrual basis)." },
    { key: "p", label: "Paid", value: s.paidMinor, unit: "money" as const, formula: "Salary payments recorded against this month." },
    { key: "pe", label: "Pending", value: s.pendingMinor, unit: "money" as const, formula: "Payable − paid." },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <TextInput type="month" aria-label="Payroll month" className="w-44" value={month} onChange={(e) => e.target.value && set({ month: e.target.value })} />
        {manage ? (
          <GhostButton onClick={generate} disabled={busy}>
            <Sparkles className="h-4 w-4 text-lime-deep" aria-hidden /> Generate {monthLabel(month)} payroll
          </GhostButton>
        ) : null}
        <span className="text-xs text-muted-2">Generates one record per monthly-salaried employee, prorated for mid-month joins/exits. Safe to run twice.</span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {tiles.map((k, i) => <KpiCard key={k.key} index={i} kpi={{ ...k, comparison: null, source: "Employee / SalaryRecord" }} />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Salary records" className="lg:col-span-2">
          <DataTable
            rows={data.rows as unknown as Record<string, unknown>[]}
            rowKey={(r) => String(r.id)}
            onRowClick={manage ? (r) => (r.status !== "VOID" ? setSelected(r as unknown as Salary) : undefined) : undefined}
            columns={[
              { key: "employeeCode", label: "ID", className: "font-mono text-xs" },
              { key: "employeeName", label: "Employee" },
              { key: "departmentName", label: "Department" },
              { key: "baseMinor", label: "Base", unit: "money" },
              { key: "incentiveMinor", label: "Incentive", unit: "money" },
              { key: "deductionMinor", label: "Deduction", unit: "money" },
              { key: "payableMinor", label: "Payable", unit: "money" },
              { key: "paidMinor", label: "Paid", unit: "money" },
              { key: "status", label: "Status", render: (r) => <Badge>{r.status as string}</Badge> },
            ]}
            empty={<Empty title={`No payroll for ${monthLabel(month)} yet`}>Use “Generate payroll” to create this month’s records.</Empty>}
          />
        </Panel>
        <div className="flex flex-col gap-4">
          <Panel title="By department"><BarList unit="money" rows={s.byDepartment} empty="No salary records this month." /></Panel>
          <Panel title="Payroll trend">
            <TrendChart height={200} data={s.trend.map((t) => ({ label: monthLabel(t.month).replace(/ \d{2}(\d{2})$/, " '$1"), payable: t.payableMinor }))} series={[{ key: "payable", label: "Payable", color: FIN_VIZ.lime }]} />
          </Panel>
        </div>
      </div>
      <SalaryDrawer record={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

/* ---------------------------------------------------------- departments */

function DepartmentsTab({ departments, manage }: { departments: Department[]; manage: boolean }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    const res = await fetchWithToast("/api/admin/finance/departments", json("POST", { name }), { error: "Couldn't add the department", success: "Department added" });
    setBusy(false);
    if (res) {
      setName("");
      invalidateApi("/api/admin/finance/departments");
    }
  };
  const toggle = async (d: Department) => {
    const res = await fetchWithToast(`/api/admin/finance/departments/${d.id}`, json("PATCH", { name: d.name, description: d.description, isActive: !d.isActive }), { error: "Couldn't update the department" });
    if (res) invalidateApi("/api/admin/finance/departments");
  };
  return (
    <Panel title="Departments" description="Used to group salaries and expenses. Deactivate instead of deleting so history stays intact.">
      {manage ? (
        <div className="mb-4 flex gap-2">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="New department name" className="max-w-xs" />
          <PrimaryButton busy={busy} disabled={name.trim().length < 2} onClick={add}>Add</PrimaryButton>
        </div>
      ) : null}
      <DataTable
        rows={departments as unknown as Record<string, unknown>[]}
        rowKey={(r) => String(r.id)}
        columns={[
          { key: "name", label: "Department" },
          { key: "employees", label: "Employees", unit: "count" },
          { key: "isActive", label: "Status", render: (r) => <Badge tone={r.isActive ? "good" : "neutral"}>{r.isActive ? "Active" : "Inactive"}</Badge> },
          ...(manage ? [{ key: "act", label: "", align: "right" as const, render: (r: Record<string, unknown>) => <button type="button" className="text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline" onClick={() => toggle(r as unknown as Department)}>{r.isActive ? "Deactivate" : "Activate"}</button> }] : []),
        ]}
      />
    </Panel>
  );
}

export default function FinanceTeamPage() {
  const { can, loaded } = usePermissions();
  const { get, set } = useUrlState();
  const tab = get("tab", "payroll") as "payroll" | "employees" | "departments";
  const { data, error } = useApi<{ departments: Department[] }>("/api/admin/finance/departments");
  if (loaded && !can("payroll.read")) return <ErrorCard error="Salary data needs the payroll.read permission. Ask a super admin if you need it." />;
  if (error && !data) return <ErrorCard error={error} />;
  const departments = data?.departments ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Segmented label="Team view" value={tab} onChange={(v) => set({ tab: v === "payroll" ? null : v })} options={[{ value: "payroll", label: "Payroll" }, { value: "employees", label: "Employees" }, { value: "departments", label: "Departments" }]} />
      </div>
      {tab === "payroll" ? <PayrollTab manage={can("payroll.manage")} /> : tab === "employees" ? <EmployeesTab departments={departments} manage={can("payroll.manage")} /> : <DepartmentsTab departments={departments} manage={can("finance.manage")} />}
    </div>
  );
}
