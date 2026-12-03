"use client";

import { Suspense } from "react";
import { Wallet } from "lucide-react";
import { usePermissions } from "@/lib/client/usePermissions";
import { useUrlState } from "@/lib/client/useUrlState";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/cn";
import { OverviewTab } from "@/components/billing/admin/OverviewTab";
import { TransactionsTab } from "@/components/billing/admin/TransactionsTab";
import { PlansTab } from "@/components/billing/admin/PlansTab";
import { DiscountsTab } from "@/components/billing/admin/DiscountsTab";
import { RevenueShareTab } from "@/components/billing/admin/RevenueShareTab";
import { StudentWalletTab } from "@/components/billing/admin/StudentWalletTab";
import { RemindersTab } from "@/components/billing/admin/RemindersTab";
import { ReconciliationTab } from "@/components/billing/admin/ReconciliationTab";
import { SettingsTab } from "@/components/billing/admin/SettingsTab";

const TABS = [
  { key: "overview", label: "Overview", perm: ["payments.read"] },
  { key: "transactions", label: "Transactions", perm: ["payments.read"] },
  { key: "student", label: "Student fees", perm: ["payments.read"] },
  { key: "plans", label: "Fee plans", perm: ["fees.manage", "payments.read"] },
  { key: "discounts", label: "Discounts", perm: ["fees.manage"] },
  { key: "share", label: "Revenue share", perm: ["fees.manage", "billing.reconcile"] },
  { key: "reminders", label: "Reminders", perm: ["payments.read"] },
  { key: "reconciliation", label: "Reconciliation", perm: ["billing.reconcile"] },
  { key: "settings", label: "Settings", perm: ["fees.manage"] },
] as const;

export default function AdminBillingPage() {
  return (
    <Suspense fallback={null}>
      <BillingConsole />
    </Suspense>
  );
}

function BillingConsole() {
  const perms = usePermissions();
  const url = useUrlState();
  const tab = url.get("tab", "overview");
  const setTab = (key: string) => url.set({ tab: key });
  const visible = TABS.filter((t) => t.perm.some((p) => perms.can(p)));

  if (perms.loaded && visible.length === 0) {
    return <EmptyState icon={Wallet} title="No access" description="You don't have permission to view fees and payments." />;
  }
  const active = visible.find((t) => t.key === tab)?.key ?? visible[0]?.key ?? "overview";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Fees & billing" description="Fee plans, parent payments, class credits, reminders and reconciliation. Every figure here comes from recorded transactions." />
      <nav className="-mx-1 flex gap-1 overflow-x-auto pb-1" aria-label="Billing sections">
        {visible.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition",
              active === t.key ? "bg-ink text-white" : "text-muted hover:bg-surface hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {active === "overview" ? <OverviewTab onOpen={setTab} /> : null}
      {active === "transactions" ? <TransactionsTab canRefund={perms.can("payments.refund")} /> : null}
      {active === "student" ? <StudentWalletTab canAdjust={perms.can("wallet.adjust")} /> : null}
      {active === "plans" ? <PlansTab canEdit={perms.can("fees.manage")} /> : null}
      {active === "discounts" ? <DiscountsTab /> : null}
      {active === "share" ? <RevenueShareTab canEdit={perms.can("fees.manage")} /> : null}
      {active === "reminders" ? <RemindersTab canManage={perms.can("fees.manage")} /> : null}
      {active === "reconciliation" ? <ReconciliationTab canOpenLegacy={perms.can("wallet.adjust")} /> : null}
      {active === "settings" ? <SettingsTab /> : null}
    </div>
  );
}
