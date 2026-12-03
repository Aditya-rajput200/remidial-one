import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { recordAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { issueUpdateSchema } from "@/lib/validation/billing";
import { runReconciliation } from "@/lib/billing/reconcile";
import { openLegacyLedgers, runBillingAutomation } from "@/lib/billing/automation";
import { recentJobRuns } from "@/lib/billing/jobs";
import { getBillingPolicy } from "@/lib/billing/settings";
import { BillingValidationError } from "@/lib/billing/errors";

export const maxDuration = 300;

const STATUSES = ["OPEN", "RESOLVED", "IGNORED"] as const;

export async function GET(request: NextRequest) {
  try {
    await requirePermission("billing.reconcile");
    const raw = request.nextUrl.searchParams.get("status") ?? "OPEN";
    const status = STATUSES.find((s) => s === raw);
    const [issues, runs, jobs, legacyLots] = await Promise.all([
      prisma.reconciliationIssue.findMany({ where: status ? { status } : {}, orderBy: [{ severity: "desc" }, { lastSeenAt: "desc" }], take: 300 }),
      prisma.reconciliationRun.findMany({ orderBy: { startedAt: "desc" }, take: 10 }),
      recentJobRuns(30),
      prisma.studentPackage.count({ where: { activatedAt: { not: null }, walletTransactions: { none: { type: "PACKAGE_PURCHASE" } } } }),
    ]);
    return NextResponse.json({ issues, runs, jobs, legacyLots });
  } catch (error) {
    return errorResponse(error);
  }
}

/** { action: "run" | "open-legacy" | "automation" } */
export async function POST(request: NextRequest) {
  try {
    const { action } = (await request.json()) as { action?: string };
    if (action === "run") {
      const actor = await requirePermission("billing.reconcile");
      const result = await runReconciliation(await getBillingPolicy(), actor.id);
      await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.RECONCILIATION_RUN, resourceType: "ReconciliationRun", resourceId: result.runId, metadata: result });
      return NextResponse.json(result);
    }
    if (action === "open-legacy") {
      const actor = await requirePermission("wallet.adjust");
      const result = await openLegacyLedgers(actor.id);
      await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.WALLET_ADJUSTED, resourceType: "ClassWallet", metadata: { legacyOpening: result } });
      return NextResponse.json(result);
    }
    if (action === "automation") {
      await requirePermission("billing.reconcile");
      return NextResponse.json({ jobs: await runBillingAutomation() });
    }
    throw new BillingValidationError("Unknown action");
  } catch (error) {
    return errorResponse(error);
  }
}

/** Resolve / ignore / reopen one issue — a note, never a change to the money. */
export async function PATCH(request: NextRequest) {
  try {
    const actor = await requirePermission("billing.reconcile");
    const input = issueUpdateSchema.parse(await request.json());
    const reopening = input.status === "OPEN";
    const row = await prisma.reconciliationIssue.update({
      where: { id: input.id },
      data: { status: input.status, resolutionNote: input.note ?? null, resolvedById: reopening ? null : actor.id, resolvedAt: reopening ? null : new Date() },
    });
    await recordAuditLog({ actorId: actor.id, action: AUDIT_ACTIONS.RECONCILIATION_ISSUE_UPDATED, resourceType: "ReconciliationIssue", resourceId: row.id, metadata: input });
    return NextResponse.json({ issue: row });
  } catch (error) {
    return errorResponse(error);
  }
}
