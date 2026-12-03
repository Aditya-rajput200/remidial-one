import "server-only";
import type { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit/log";
import { FinanceNotFoundError, FinanceValidationError } from "@/lib/finance/errors";
import { assertPeriodsOpen, closedMonths } from "@/lib/finance/periodLock";
import { expensePaymentStatus } from "@/lib/finance/payroll";
import { daysInMonth, dateColumnToKey, keyToDateColumn, parseMonthKey } from "@/lib/finance/periods";
import type { categorySchema, expenseSchema, expenseUpdateSchema } from "@/lib/finance/validation";

/**
 * Expenses are never deleted. A wrong entry is VOIDed (kept, excluded from
 * every total, reason audited); a correction is an edit with an audit entry.
 * Salaries are NOT entered here — they come from payroll — so the SALARIES
 * system category is refused to prevent counting them twice.
 */

export const DEFAULT_CATEGORIES: { name: string; budgetGroup: Prisma.ExpenseCategoryCreateInput["budgetGroup"]; systemKey?: string }[] = [
  { name: "Employee salaries", budgetGroup: "SALARIES", systemKey: "SALARIES" },
  { name: "Marketing and advertisements", budgetGroup: "MARKETING", systemKey: "MARKETING" },
  { name: "Payment gateway charges", budgetGroup: "OTHER", systemKey: "GATEWAY" },
  { name: "Hosting and cloud infrastructure", budgetGroup: "HOSTING_SOFTWARE" },
  { name: "Software subscriptions", budgetGroup: "HOSTING_SOFTWARE" },
  { name: "Domain and email services", budgetGroup: "HOSTING_SOFTWARE" },
  { name: "Office rent", budgetGroup: "OPERATIONS" },
  { name: "Internet and utilities", budgetGroup: "OPERATIONS" },
  { name: "Sales expenses", budgetGroup: "SALES" },
  { name: "Counselling expenses", budgetGroup: "COUNSELLING" },
  { name: "Operations", budgetGroup: "OPERATIONS" },
  { name: "Customer support", budgetGroup: "OPERATIONS" },
  { name: "Travel", budgetGroup: "OTHER" },
  { name: "Professional services", budgetGroup: "OTHER" },
  { name: "Other expenses", budgetGroup: "OTHER" },
];

export async function listCategories() {
  const rows = await prisma.expenseCategory.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }], include: { _count: { select: { expenses: true } } } });
  return rows.map((c) => ({ id: c.id, name: c.name, systemKey: c.systemKey, budgetGroup: c.budgetGroup, isActive: c.isActive, expenses: c._count.expenses }));
}

export async function saveCategory(actorId: string, input: z.infer<typeof categorySchema>, id?: string) {
  const before = id ? await prisma.expenseCategory.findUnique({ where: { id } }) : null;
  if (id && !before) throw new FinanceNotFoundError("Category not found");
  if (before?.systemKey && input.budgetGroup !== before.budgetGroup) throw new FinanceValidationError("Built-in categories keep their budget group.");
  const row = id ? await prisma.expenseCategory.update({ where: { id }, data: input }) : await prisma.expenseCategory.create({ data: input });
  await recordAuditLog({ actorId, action: id ? "finance.category.update" : "finance.category.create", resourceType: "ExpenseCategory", resourceId: row.id, metadata: { before, after: row } });
  return row;
}

type ExpenseRow = Prisma.BusinessExpenseGetPayload<{
  include: { category: { select: { name: true; systemKey: true; budgetGroup: true } }; department: { select: { name: true } }; campaign: { select: { name: true } } };
}>;

export function serializeExpense(e: ExpenseRow) {
  return {
    id: e.id,
    number: `EXP-${String(e.expenseNumber).padStart(5, "0")}`,
    title: e.title,
    categoryId: e.categoryId,
    categoryName: e.category.name,
    budgetGroup: e.category.budgetGroup,
    departmentId: e.departmentId,
    departmentName: e.department?.name ?? null,
    campaignId: e.campaignId,
    campaignName: e.campaign?.name ?? null,
    vendor: e.vendor,
    amountMinor: e.amountMinor,
    taxMinor: e.taxMinor,
    totalMinor: e.amountMinor + e.taxMinor,
    expenseDate: dateColumnToKey(e.expenseDate),
    dueDate: e.dueDate ? dateColumnToKey(e.dueDate) : null,
    paidDate: e.paidDate ? dateColumnToKey(e.paidDate) : null,
    paidMinor: e.paidMinor,
    paymentMethod: e.paymentMethod,
    paymentStatus: e.paymentStatus,
    costBehaviour: e.costBehaviour,
    recurrence: e.recurrence,
    recurrenceEndsAt: e.recurrenceEndsAt ? dateColumnToKey(e.recurrenceEndsAt) : null,
    recurringTemplateId: e.recurringTemplateId,
    recurrencePeriod: e.recurrencePeriod,
    isPlanned: e.isPlanned,
    status: e.status,
    voidReason: e.voidReason,
    attachmentUrl: e.attachmentUrl,
    description: e.description,
    approvedById: e.approvedById,
    approvedAt: e.approvedAt?.toISOString() ?? null,
    createdAt: e.createdAt.toISOString(),
  };
}

const include = {
  category: { select: { name: true, systemKey: true, budgetGroup: true } },
  department: { select: { name: true } },
  campaign: { select: { name: true } },
} as const;

export type ExpenseFilter = {
  fromKey: string;
  toKey: string;
  categoryId?: string;
  departmentId?: string;
  paymentStatus?: string;
  status?: string;
  kind?: "actual" | "planned" | "recurring";
  q?: string;
  page: number;
  pageSize: number;
};

export async function listExpenses(f: ExpenseFilter) {
  const where: Prisma.BusinessExpenseWhereInput = {
    expenseDate: { gte: keyToDateColumn(f.fromKey), lte: keyToDateColumn(f.toKey) },
    ...(f.categoryId ? { categoryId: f.categoryId } : {}),
    ...(f.departmentId ? { departmentId: f.departmentId } : {}),
    ...(f.paymentStatus === "OPEN" ? { paymentStatus: { not: "PAID" } } : f.paymentStatus && ["UNPAID", "PARTIALLY_PAID", "PAID"].includes(f.paymentStatus) ? { paymentStatus: f.paymentStatus as "PAID" } : {}),
    ...(f.status === "POSTED" || f.status === "VOID" ? { status: f.status } : {}),
    ...(f.kind === "planned" ? { isPlanned: true } : f.kind === "actual" ? { isPlanned: false } : {}),
    ...(f.kind === "recurring" ? { OR: [{ recurrence: { not: "NONE" } }, { recurringTemplateId: { not: null } }] } : {}),
    ...(f.q ? { AND: [{ OR: [{ title: { contains: f.q, mode: "insensitive" } }, { vendor: { contains: f.q, mode: "insensitive" } }] }] } : {}),
  };
  const [total, rows, sums] = await Promise.all([
    prisma.businessExpense.count({ where }),
    prisma.businessExpense.findMany({ where, include, orderBy: [{ expenseDate: "desc" }, { expenseNumber: "desc" }], skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
    prisma.businessExpense.aggregate({ where: { ...where, status: "POSTED" }, _sum: { amountMinor: true, taxMinor: true, paidMinor: true } }),
  ]);
  return {
    total,
    page: f.page,
    pageSize: f.pageSize,
    rows: rows.map(serializeExpense),
    sums: { amountMinor: sums._sum.amountMinor ?? 0, taxMinor: sums._sum.taxMinor ?? 0, paidMinor: sums._sum.paidMinor ?? 0 },
  };
}

async function assertCategoryUsable(categoryId: string) {
  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category) throw new FinanceValidationError("Pick a valid category.");
  if (category.systemKey === "SALARIES") throw new FinanceValidationError("Salaries are recorded in Payroll, not as expenses (so they're never counted twice).");
  if (!category.isActive) throw new FinanceValidationError(`"${category.name}" is deactivated.`);
  return category;
}

function money(input: { amountMinor: number; taxMinor: number; paidMinor: number }) {
  const total = input.amountMinor + input.taxMinor;
  if (input.paidMinor > total) throw new FinanceValidationError("Paid amount can't exceed the expense total.");
  return expensePaymentStatus(total, input.paidMinor);
}

export async function createExpense(actorId: string, input: z.infer<typeof expenseSchema>) {
  await assertPeriodsOpen(input.expenseDate.slice(0, 7));
  await assertCategoryUsable(input.categoryId);
  if (input.recurrence !== "NONE" && input.isPlanned) throw new FinanceValidationError("A recurring template must be an actual expense.");
  const paymentStatus = money(input);
  const row = await prisma.businessExpense.create({
    data: {
      title: input.title,
      categoryId: input.categoryId,
      departmentId: input.departmentId || null,
      campaignId: input.campaignId || null,
      vendor: input.vendor,
      amountMinor: input.amountMinor,
      taxMinor: input.taxMinor,
      expenseDate: keyToDateColumn(input.expenseDate),
      dueDate: input.dueDate ? keyToDateColumn(input.dueDate) : null,
      paidDate: input.paidDate ? keyToDateColumn(input.paidDate) : input.paidMinor > 0 ? keyToDateColumn(input.expenseDate) : null,
      paidMinor: input.paidMinor,
      paymentMethod: input.paymentMethod,
      paymentStatus,
      costBehaviour: input.costBehaviour,
      recurrence: input.recurrence,
      recurrenceEndsAt: input.recurrenceEndsAt ? keyToDateColumn(input.recurrenceEndsAt) : null,
      recurrencePeriod: input.recurrence !== "NONE" ? input.expenseDate.slice(0, 7) : null,
      isPlanned: input.isPlanned,
      attachmentUrl: input.attachmentUrl ?? null,
      description: input.description,
      createdById: actorId,
      ...(input.approve ? { approvedById: actorId, approvedAt: new Date() } : {}),
    },
    include,
  });
  await recordAuditLog({ actorId, action: "finance.expense.create", resourceType: "BusinessExpense", resourceId: row.id, metadata: { after: serializeExpense(row) } });
  return serializeExpense(row);
}

export async function updateExpense(actorId: string, id: string, input: z.infer<typeof expenseUpdateSchema>) {
  const current = await prisma.businessExpense.findUnique({ where: { id }, include });
  if (!current) throw new FinanceNotFoundError("Expense not found");
  if (current.status === "VOID") throw new FinanceValidationError("This expense is void and can't be changed.");
  const currentMonth = dateColumnToKey(current.expenseDate).slice(0, 7);
  await assertPeriodsOpen(currentMonth, input.expenseDate?.slice(0, 7));

  if (input.void) {
    const row = await prisma.businessExpense.update({
      where: { id },
      data: { status: "VOID", voidReason: input.void.reason, voidedAt: new Date(), voidedById: actorId },
      include,
    });
    await recordAuditLog({ actorId, action: "finance.expense.void", resourceType: "BusinessExpense", resourceId: id, metadata: { reason: input.void.reason, before: serializeExpense(current) } });
    return serializeExpense(row);
  }

  if (input.categoryId && input.categoryId !== current.categoryId) await assertCategoryUsable(input.categoryId);
  const amountMinor = input.amountMinor ?? current.amountMinor;
  const taxMinor = input.taxMinor ?? current.taxMinor;
  const paidMinor = input.paidMinor ?? current.paidMinor;
  const changesMoney = amountMinor !== current.amountMinor || taxMinor !== current.taxMinor || (input.expenseDate && input.expenseDate !== dateColumnToKey(current.expenseDate));
  if (changesMoney && !input.reason?.trim()) throw new FinanceValidationError("Changing the amount or date of a posted expense needs a reason (it's audited).");
  const paymentStatus = money({ amountMinor, taxMinor, paidMinor });
  const row = await prisma.businessExpense.update({
    where: { id, updatedAt: current.updatedAt },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.departmentId !== undefined ? { departmentId: input.departmentId || null } : {}),
      ...(input.campaignId !== undefined ? { campaignId: input.campaignId || null } : {}),
      ...(input.vendor !== undefined ? { vendor: input.vendor } : {}),
      amountMinor,
      taxMinor,
      paidMinor,
      paymentStatus,
      ...(input.expenseDate ? { expenseDate: keyToDateColumn(input.expenseDate) } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate ? keyToDateColumn(input.dueDate) : null } : {}),
      ...(input.paidDate !== undefined ? { paidDate: input.paidDate ? keyToDateColumn(input.paidDate) : null } : {}),
      ...(input.paymentMethod !== undefined ? { paymentMethod: input.paymentMethod } : {}),
      ...(input.costBehaviour ? { costBehaviour: input.costBehaviour } : {}),
      ...(input.recurrence ? { recurrence: input.recurrence } : {}),
      ...(input.recurrenceEndsAt !== undefined ? { recurrenceEndsAt: input.recurrenceEndsAt ? keyToDateColumn(input.recurrenceEndsAt) : null } : {}),
      ...(input.isPlanned !== undefined ? { isPlanned: input.isPlanned } : {}),
      ...(input.attachmentUrl !== undefined ? { attachmentUrl: input.attachmentUrl } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.approve ? { approvedById: actorId, approvedAt: new Date() } : {}),
    },
    include,
  });
  await recordAuditLog({
    actorId,
    action: "finance.expense.update",
    resourceType: "BusinessExpense",
    resourceId: id,
    metadata: { before: serializeExpense(current), after: serializeExpense(row), reason: input.reason ?? null },
  });
  return serializeExpense(row);
}

/**
 * Generates recurring occurrences for `month`. Idempotent by construction:
 * unique(recurringTemplateId, recurrencePeriod) + skipDuplicates, so a retry,
 * a double-fired cron or a manual "Run now" can never create a second copy.
 * A closed month is skipped (and reported), never written to.
 */
export async function generateRecurringExpenses(actorId: string | null, month: string) {
  const closed = await closedMonths();
  if (closed.has(month)) return { month, templates: 0, created: 0, skippedClosed: true };
  const { y, m } = parseMonthKey(month);
  const templates = await prisma.businessExpense.findMany({
    where: { recurrence: { in: ["MONTHLY", "ANNUAL"] }, status: "POSTED", recurringTemplateId: null, isPlanned: false },
  });
  const data: Prisma.BusinessExpenseCreateManyInput[] = [];
  for (const t of templates) {
    const startKey = dateColumnToKey(t.expenseDate);
    const startMonth = startKey.slice(0, 7);
    if (month <= startMonth) continue;
    if (t.recurrenceEndsAt && `${month}-01` > dateColumnToKey(t.recurrenceEndsAt)) continue;
    if (t.recurrence === "ANNUAL" && startKey.slice(5, 7) !== month.slice(5, 7)) continue;
    const day = Math.min(Number(startKey.slice(8, 10)), daysInMonth(y, m));
    data.push({
      title: t.title,
      categoryId: t.categoryId,
      departmentId: t.departmentId,
      campaignId: t.campaignId,
      vendor: t.vendor,
      amountMinor: t.amountMinor,
      taxMinor: t.taxMinor,
      expenseDate: keyToDateColumn(`${month}-${String(day).padStart(2, "0")}`),
      paymentStatus: "UNPAID",
      costBehaviour: t.costBehaviour,
      recurrence: "NONE",
      recurringTemplateId: t.id,
      recurrencePeriod: month,
      description: t.description,
      createdById: actorId,
    });
  }
  const created = data.length ? await prisma.businessExpense.createMany({ data, skipDuplicates: true }) : { count: 0 };
  if (created.count) {
    await recordAuditLog({ actorId, action: "finance.expense.recurring", resourceType: "BusinessExpense", metadata: { month, templates: templates.length, created: created.count } });
  }
  return { month, templates: templates.length, created: created.count, skippedClosed: false };
}

/** Expense analytics for a range (planned vs actual, paid vs unpaid, recurring commitment). */
export async function expenseAnalytics(fromKey: string, toKey: string) {
  const where = { expenseDate: { gte: keyToDateColumn(fromKey), lte: keyToDateColumn(toKey) }, status: "POSTED" as const };
  const [actual, planned, paid, unpaid, recurring] = await Promise.all([
    prisma.businessExpense.aggregate({ where: { ...where, isPlanned: false }, _sum: { amountMinor: true, taxMinor: true } }),
    prisma.businessExpense.aggregate({ where: { ...where, isPlanned: true }, _sum: { amountMinor: true, taxMinor: true } }),
    prisma.businessExpense.aggregate({ where: { ...where, isPlanned: false }, _sum: { paidMinor: true } }),
    prisma.businessExpense.aggregate({ where: { ...where, isPlanned: false, paymentStatus: { not: "PAID" } }, _sum: { amountMinor: true, taxMinor: true, paidMinor: true }, _count: { _all: true } }),
    prisma.businessExpense.findMany({
      where: { recurrence: { not: "NONE" }, status: "POSTED", recurringTemplateId: null },
      select: { amountMinor: true, taxMinor: true, recurrence: true, recurrenceEndsAt: true },
    }),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const monthlyCommitment = recurring
    .filter((r) => !r.recurrenceEndsAt || dateColumnToKey(r.recurrenceEndsAt) >= today)
    .reduce((s, r) => s + (r.recurrence === "ANNUAL" ? Math.round((r.amountMinor + r.taxMinor) / 12) : r.amountMinor + r.taxMinor), 0);
  const total = (a: { _sum: { amountMinor: number | null; taxMinor: number | null } }) => (a._sum.amountMinor ?? 0) + (a._sum.taxMinor ?? 0);
  return {
    actualMinor: total(actual),
    plannedMinor: total(planned),
    paidMinor: paid._sum.paidMinor ?? 0,
    unpaidMinor: total(unpaid) - (unpaid._sum.paidMinor ?? 0),
    unpaidCount: unpaid._count._all,
    recurringMonthlyCommitmentMinor: monthlyCommitment,
    recurringTemplates: recurring.length,
  };
}
