import "server-only";
import type { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/audit/log";
import { FinanceNotFoundError, FinanceValidationError } from "@/lib/finance/errors";
import { assertPeriodsOpen } from "@/lib/finance/periodLock";
import { getFinancePolicy } from "@/lib/finance/policy.server";
import { dateColumnToKey, keyToDateColumn, monthKeyOf } from "@/lib/finance/periods";
import { employeeCode, payable, prorateSalary, salaryStatus } from "@/lib/finance/payroll";
import type { departmentSchema, employeeSchema, salaryRecordSchema, salaryUpdateSchema } from "@/lib/finance/validation";

/** Team, payroll and departments. Salary data is behind payroll.read / payroll.manage. */

export async function listDepartments() {
  const rows = await prisma.financeDepartment.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { employees: true } } } });
  return rows.map((d) => ({ id: d.id, name: d.name, description: d.description, isActive: d.isActive, employees: d._count.employees }));
}

export async function saveDepartment(actorId: string, input: z.infer<typeof departmentSchema>, id?: string) {
  const before = id ? await prisma.financeDepartment.findUnique({ where: { id } }) : null;
  if (id && !before) throw new FinanceNotFoundError("Department not found");
  const row = id
    ? await prisma.financeDepartment.update({ where: { id }, data: input })
    : await prisma.financeDepartment.create({ data: { name: input.name, description: input.description, isActive: input.isActive ?? true } });
  await recordAuditLog({ actorId, action: id ? "finance.department.update" : "finance.department.create", resourceType: "FinanceDepartment", resourceId: row.id, metadata: { before, after: row } });
  return row;
}

function serializeEmployee(e: Awaited<ReturnType<typeof prisma.employee.findFirstOrThrow>> & { department?: { name: string } | null }) {
  return {
    ...e,
    code: employeeCode(e.employeeNumber),
    joiningDate: dateColumnToKey(e.joiningDate),
    exitDate: e.exitDate ? dateColumnToKey(e.exitDate) : null,
    departmentName: e.department?.name ?? null,
  };
}

export async function listEmployees(filter: { status?: string; departmentId?: string; q?: string }) {
  const rows = await prisma.employee.findMany({
    where: {
      ...(filter.status === "ACTIVE" || filter.status === "ON_LEAVE" || filter.status === "EXITED" ? { status: filter.status } : {}),
      ...(filter.departmentId ? { departmentId: filter.departmentId } : {}),
      ...(filter.q ? { OR: [{ name: { contains: filter.q, mode: "insensitive" } }, { designation: { contains: filter.q, mode: "insensitive" } }] } : {}),
    },
    orderBy: [{ status: "asc" }, { name: "asc" }],
    include: { department: { select: { name: true } } },
  });
  return rows.map(serializeEmployee);
}

export async function saveEmployee(actorId: string, input: z.infer<typeof employeeSchema>, id?: string) {
  if (input.exitDate && input.exitDate < input.joiningDate) throw new FinanceValidationError("The exit date is before the joining date.");
  if (input.salaryType === "MONTHLY_FIXED" && !input.baseSalaryMinor) {
    // Allowed (an unpaid founder / volunteer), but recorded explicitly.
  }
  const data = {
    name: input.name,
    departmentId: input.departmentId || null,
    designation: input.designation,
    email: input.email ?? null,
    phone: input.phone,
    joiningDate: keyToDateColumn(input.joiningDate),
    exitDate: input.exitDate ? keyToDateColumn(input.exitDate) : null,
    status: input.exitDate && input.status === "ACTIVE" && input.exitDate < new Date().toISOString().slice(0, 10) ? ("EXITED" as const) : input.status,
    salaryType: input.salaryType,
    baseSalaryMinor: input.baseSalaryMinor ?? null,
    variableSalaryMinor: input.variableSalaryMinor ?? null,
    incentiveNote: input.incentiveNote,
    payrollFrequency: input.payrollFrequency,
    notes: input.notes,
    userId: input.userId || null,
  };
  const before = id ? await prisma.employee.findUnique({ where: { id } }) : null;
  if (id && !before) throw new FinanceNotFoundError("Employee not found");
  const row = id
    ? await prisma.employee.update({ where: { id }, data, include: { department: { select: { name: true } } } })
    : await prisma.employee.create({ data: { ...data, createdById: actorId }, include: { department: { select: { name: true } } } });
  await recordAuditLog({
    actorId,
    action: id ? "finance.employee.update" : "finance.employee.create",
    resourceType: "Employee",
    resourceId: row.id,
    metadata: { before, after: { ...data, id: row.id } },
  });
  return serializeEmployee(row);
}

type SalaryRow = Awaited<ReturnType<typeof prisma.salaryRecord.findFirstOrThrow>>;
function serializeSalary(r: SalaryRow & { employee?: { name: string; employeeNumber: number; department: { name: string } | null } }) {
  return {
    ...r,
    paymentDate: r.paymentDate ? dateColumnToKey(r.paymentDate) : null,
    pendingMinor: r.status === "VOID" ? 0 : r.payableMinor - r.paidMinor,
    employeeName: r.employee?.name ?? null,
    employeeCode: r.employee ? employeeCode(r.employee.employeeNumber) : null,
    departmentName: r.employee?.department?.name ?? null,
  };
}

export async function listPayroll(month: string | null) {
  const rows = await prisma.salaryRecord.findMany({
    where: month ? { payrollMonth: month } : {},
    orderBy: [{ payrollMonth: "desc" }, { createdAt: "asc" }],
    take: 500,
    include: { employee: { select: { name: true, employeeNumber: true, department: { select: { name: true } } } } },
  });
  return rows.map(serializeSalary);
}

/** Payroll dashboard figures for a month + a 12-month trend. */
export async function payrollSummary(month: string) {
  const [active, commitment, records, trend] = await Promise.all([
    prisma.employee.count({ where: { status: { not: "EXITED" } } }),
    prisma.employee.aggregate({ where: { status: { not: "EXITED" } }, _sum: { baseSalaryMinor: true, variableSalaryMinor: true } }),
    prisma.salaryRecord.findMany({
      where: { payrollMonth: month, status: { not: "VOID" } },
      select: { payableMinor: true, paidMinor: true, employee: { select: { department: { select: { name: true } } } } },
    }),
    prisma.salaryRecord.groupBy({ by: ["payrollMonth"], where: { status: { not: "VOID" } }, _sum: { payableMinor: true, paidMinor: true }, orderBy: { payrollMonth: "asc" } }),
  ]);
  const byDept = new Map<string, number>();
  for (const r of records) {
    const name = r.employee.department?.name ?? "Unassigned";
    byDept.set(name, (byDept.get(name) ?? 0) + r.payableMinor);
  }
  const accrued = records.reduce((s, r) => s + r.payableMinor, 0);
  const paid = records.reduce((s, r) => s + r.paidMinor, 0);
  return {
    month,
    activeEmployees: active,
    monthlyCommitmentMinor: (commitment._sum.baseSalaryMinor ?? 0) + (commitment._sum.variableSalaryMinor ?? 0),
    accruedMinor: accrued,
    paidMinor: paid,
    pendingMinor: accrued - paid,
    byDepartment: [...byDept.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
    trend: trend.slice(-12).map((t) => ({ month: t.payrollMonth, payableMinor: t._sum.payableMinor ?? 0, paidMinor: t._sum.paidMinor ?? 0 })),
  };
}

export async function createSalaryRecord(actorId: string, input: z.infer<typeof salaryRecordSchema>) {
  await assertPeriodsOpen(input.payrollMonth);
  const employee = await prisma.employee.findUnique({ where: { id: input.employeeId } });
  if (!employee) throw new FinanceNotFoundError("Employee not found");
  const policy = await getFinancePolicy();
  const proration =
    input.baseMinor !== null && input.baseMinor !== undefined
      ? { baseMinor: input.baseMinor, workedDays: null, daysInMonth: null }
      : prorateSalary(
          employee.baseSalaryMinor ?? 0,
          input.payrollMonth,
          dateColumnToKey(employee.joiningDate),
          employee.exitDate ? dateColumnToKey(employee.exitDate) : null,
          policy.payrollProration,
        );
  const payableMinor = payableOrThrow(proration.baseMinor, input.incentiveMinor, input.deductionMinor);
  const row = await prisma.salaryRecord.create({
    data: {
      employeeId: employee.id,
      payrollMonth: input.payrollMonth,
      baseMinor: proration.baseMinor,
      proratedDays: proration.workedDays,
      daysInMonth: proration.daysInMonth,
      incentiveMinor: input.incentiveMinor,
      deductionMinor: input.deductionMinor,
      payableMinor,
      status: salaryStatus(payableMinor, 0),
      notes: input.notes,
      createdById: actorId,
    },
  });
  await recordAuditLog({ actorId, action: "finance.payroll.create", resourceType: "SalaryRecord", resourceId: row.id, metadata: { employeeId: employee.id, payrollMonth: input.payrollMonth, payableMinor } });
  return serializeSalary(row);
}

function payableOrThrow(base: number, incentive: number, deduction: number) {
  try {
    return payable(base, incentive, deduction);
  } catch (error) {
    throw new FinanceValidationError((error as Error).message);
  }
}

/**
 * Creates the month's salary records for every employee on the books that
 * month. Idempotent: unique(employeeId, payrollMonth) + skipDuplicates means
 * running it twice creates nothing the second time.
 */
export async function generatePayroll(actorId: string | null, payrollMonth: string) {
  await assertPeriodsOpen(payrollMonth);
  const policy = await getFinancePolicy();
  // Monthly-fixed staff only; hourly / contract / commission pay is entered by
  // hand. Employees not on the books that month prorate to 0 days and drop out.
  const employees = await prisma.employee.findMany({ where: { salaryType: "MONTHLY_FIXED", baseSalaryMinor: { gt: 0 } } });
  const data = employees
    .map((e) => {
      const p = prorateSalary(e.baseSalaryMinor ?? 0, payrollMonth, dateColumnToKey(e.joiningDate), e.exitDate ? dateColumnToKey(e.exitDate) : null, policy.payrollProration);
      return { e, p };
    })
    .filter(({ p }) => p.workedDays > 0)
    .map(({ e, p }) => ({
      employeeId: e.id,
      payrollMonth,
      baseMinor: p.baseMinor,
      proratedDays: p.prorated ? p.workedDays : null,
      daysInMonth: p.daysInMonth,
      payableMinor: p.baseMinor,
      status: salaryStatus(p.baseMinor, 0),
      createdById: actorId,
    }));
  const created = await prisma.salaryRecord.createMany({ data, skipDuplicates: true });
  await recordAuditLog({ actorId, action: "finance.payroll.generate", resourceType: "SalaryRecord", metadata: { payrollMonth, eligible: data.length, created: created.count } });
  return { eligible: data.length, created: created.count, skipped: data.length - created.count };
}

export async function updateSalaryRecord(actorId: string, id: string, input: z.infer<typeof salaryUpdateSchema>) {
  const current = await prisma.salaryRecord.findUnique({ where: { id } });
  if (!current) throw new FinanceNotFoundError("Salary record not found");
  if (current.status === "VOID") throw new FinanceValidationError("This salary record is void.");
  await assertPeriodsOpen(current.payrollMonth, input.payment ? monthKeyOf(keyToDateColumn(input.payment.date)) : null);

  if (input.void) {
    if (current.paidMinor > 0) throw new FinanceValidationError("A record with payments can't be voided. Correct it with a deduction instead.");
    const row = await prisma.salaryRecord.update({ where: { id }, data: { status: "VOID", notes: [current.notes, `VOID: ${input.void.reason}`].filter(Boolean).join("\n") } });
    await recordAuditLog({ actorId, action: "finance.payroll.void", resourceType: "SalaryRecord", resourceId: id, metadata: { reason: input.void.reason, before: current } });
    return serializeSalary(row);
  }

  const base = input.baseMinor ?? current.baseMinor;
  const incentive = input.incentiveMinor ?? current.incentiveMinor;
  const deduction = input.deductionMinor ?? current.deductionMinor;
  const payableMinor = payableOrThrow(base, incentive, deduction);
  const paidMinor = current.paidMinor + (input.payment?.amountMinor ?? 0);
  if (paidMinor > payableMinor) throw new FinanceValidationError("That payment would pay more than the amount payable.");
  if (payableMinor !== current.payableMinor && !input.reason?.trim()) throw new FinanceValidationError("Changing the payable amount needs a reason (it's audited).");
  const row = await prisma.salaryRecord.update({
    where: { id, updatedAt: current.updatedAt },
    data: {
      baseMinor: base,
      incentiveMinor: incentive,
      deductionMinor: deduction,
      payableMinor,
      paidMinor,
      status: salaryStatus(payableMinor, paidMinor),
      ...(input.payment
        ? { paymentDate: keyToDateColumn(input.payment.date), paymentMethod: input.payment.method, paymentReference: input.payment.reference }
        : {}),
      ...(input.notes !== undefined && input.notes !== null ? { notes: input.notes } : {}),
    },
  });
  await recordAuditLog({
    actorId,
    action: input.payment ? "finance.payroll.payment" : "finance.payroll.update",
    resourceType: "SalaryRecord",
    resourceId: id,
    metadata: { before: current, after: row, reason: input.reason ?? null },
  });
  return serializeSalary(row);
}
