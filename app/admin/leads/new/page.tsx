"use client";

import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { AdminBreadcrumbs as Breadcrumbs } from "@/components/admin/AdminBreadcrumbs";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { LeadEditForm, type LeadOptions } from "@/components/admin/leads/LeadEditForm";

export default function NewLeadPage() {
  const router = useRouter();
  const { data: options } = useApi<LeadOptions>("/api/admin/leads/options");

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumbs items={[{ name: "Leads", path: "/admin/leads" }, { name: "New lead", path: "/admin/leads/new" }]} />
      <PageHeader
        title="New lead"
        description="Log a phone, walk-in or referral inquiry. Only a name and phone are required — fill the rest during follow-up."
      />
      <div className="rounded-2xl border border-border bg-white p-5 sm:p-6">
        <LeadEditForm
          initial={{}}
          options={options}
          onSaved={(id) => {
            invalidateApi("/api/admin/leads");
            router.push(`/admin/leads/${id}`);
          }}
          onCancel={() => router.push("/admin/leads")}
        />
      </div>
    </div>
  );
}
