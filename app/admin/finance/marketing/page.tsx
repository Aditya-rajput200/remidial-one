"use client";

import { useState } from "react";
import { BarChart2, Plus, Trophy, TriangleAlert } from "lucide-react";
import { useApi, invalidateApi } from "@/lib/client/apiCache";
import { usePermissions } from "@/lib/client/usePermissions";
import { fetchWithToast } from "@/lib/toast";
import type { listCampaigns, marketingAnalytics } from "@/lib/finance/marketingService";
import { useRangeQuery } from "@/components/admin/finance/FinanceShell";
import { Badge, BarList, DataTable, Drawer, Empty, ErrorCard, Field, fmtDate, fmtValue, GhostButton, InfoTip, KpiCard, MoneyInput, PageSkeleton, Panel, PrimaryButton, SelectInput, TextArea, TextInput } from "@/components/admin/finance/ui";

type Marketing = Awaited<ReturnType<typeof marketingAnalytics>>;
type CampaignRow = Marketing["campaigns"][number];
type Campaign = Awaited<ReturnType<typeof listCampaigns>>[number];

const CHANNELS: Record<string, string> = {
  META_ADS: "Meta Ads",
  GOOGLE_ADS: "Google Ads",
  INSTAGRAM_ORGANIC: "Instagram (organic)",
  FACEBOOK_ORGANIC: "Facebook (organic)",
  SEO: "SEO",
  WEBSITE: "Website",
  YOUTUBE: "YouTube",
  INFLUENCER: "Influencer",
  REFERRAL: "Referral",
  WHATSAPP: "WhatsApp",
  OFFLINE: "Offline",
  OTHER: "Other",
};
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const today = () => new Date().toISOString().slice(0, 10);

function CampaignDrawer({ open, campaign, onClose }: { open: boolean; campaign: Campaign | null; onClose: () => void }) {
  const blank = { name: "", channel: "META_ADS", objective: "", utmCampaign: "", startDate: today(), endDate: "", budgetMinor: null as number | null, status: "ACTIVE", attributionWindowDays: 90, notes: "" };
  const [form, setForm] = useState(blank);
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const key = open ? (campaign?.id ?? null) : undefined;
  if (key !== seen) {
    setSeen(key);
    if (open)
      setForm(
        campaign
          ? { name: campaign.name, channel: campaign.channel, objective: campaign.objective ?? "", utmCampaign: campaign.utmCampaign ?? "", startDate: campaign.startDate, endDate: campaign.endDate ?? "", budgetMinor: campaign.budgetMinor, status: campaign.status, attributionWindowDays: campaign.attributionWindowDays, notes: campaign.notes ?? "" }
          : blank,
      );
  }
  const [busy, setBusy] = useState(false);
  const up = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  const submit = async () => {
    setBusy(true);
    const res = await fetchWithToast(campaign ? `/api/admin/finance/campaigns/${campaign.id}` : "/api/admin/finance/campaigns", json(campaign ? "PATCH" : "POST", { ...form, endDate: form.endDate || null, utmCampaign: form.utmCampaign || null }), {
      error: "Couldn't save the campaign",
      success: campaign ? "Campaign updated" : "Campaign created — leads arriving with this utm_campaign are linked automatically.",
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
      title={campaign ? `Edit ${campaign.name}` : "New campaign"}
      description="Spend comes from expenses linked to the campaign. Leads are linked by utm_campaign (first touch)."
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <PrimaryButton busy={busy} disabled={form.name.trim().length < 2} onClick={submit}>Save campaign</PrimaryButton>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Campaign name" className="sm:col-span-2"><TextInput value={form.name} onChange={(e) => up({ name: e.target.value })} maxLength={120} /></Field>
        <Field label="Channel"><SelectInput value={form.channel} onChange={(e) => up({ channel: e.target.value })} options={Object.entries(CHANNELS).map(([value, label]) => ({ value, label }))} /></Field>
        <Field label="Status"><SelectInput value={form.status} onChange={(e) => up({ status: e.target.value })} options={["DRAFT", "ACTIVE", "PAUSED", "COMPLETED"].map((s) => ({ value: s, label: s.toLowerCase() }))} /></Field>
        <Field label="utm_campaign" hint="Lowercase; must match the link's utm_campaign exactly."><TextInput value={form.utmCampaign} onChange={(e) => up({ utmCampaign: e.target.value.toLowerCase() })} maxLength={100} placeholder="dec_class10_maths" /></Field>
        <Field label="Attribution window (days)"><TextInput type="number" min={1} max={730} value={form.attributionWindowDays} onChange={(e) => up({ attributionWindowDays: Number(e.target.value) || 90 })} /></Field>
        <Field label="Start date"><TextInput type="date" value={form.startDate} onChange={(e) => up({ startDate: e.target.value })} /></Field>
        <Field label="End date"><TextInput type="date" value={form.endDate} onChange={(e) => up({ endDate: e.target.value })} /></Field>
        <Field label="Budget"><MoneyInput value={form.budgetMinor} onChange={(v) => up({ budgetMinor: v })} /></Field>
        <Field label="Objective"><TextInput value={form.objective} onChange={(e) => up({ objective: e.target.value })} maxLength={200} /></Field>
        <Field label="Notes" className="sm:col-span-2"><TextArea value={form.notes} onChange={(e) => up({ notes: e.target.value })} maxLength={1000} /></Field>
      </div>
    </Drawer>
  );
}

function MetricsDrawer({ campaign, onClose }: { campaign: CampaignRow | null; onClose: () => void }) {
  const [form, setForm] = useState({ metricDate: today(), impressions: "", clicks: "", leads: "", qualifiedLeads: "", demosBooked: "", demosCompleted: "", payingCustomers: "", attributedRevenueMinor: null as number | null, notes: "" });
  const [busy, setBusy] = useState(false);
  const n = (v: string) => (v === "" ? null : Math.max(0, Math.floor(Number(v))));
  const submit = async () => {
    if (!campaign) return;
    setBusy(true);
    const res = await fetchWithToast(
      `/api/admin/finance/campaigns/${campaign.id}/metrics`,
      json("POST", { metricDate: form.metricDate, impressions: n(form.impressions), clicks: n(form.clicks), leads: n(form.leads), qualifiedLeads: n(form.qualifiedLeads), demosBooked: n(form.demosBooked), demosCompleted: n(form.demosCompleted), payingCustomers: n(form.payingCustomers), attributedRevenueMinor: form.attributedRevenueMinor, dataSource: "MANUAL", notes: form.notes || null }),
      { error: "Couldn't save the metrics", success: "Metrics saved (one entry per day — saving the same day again replaces it)" },
    );
    setBusy(false);
    if (res) {
      invalidateApi("/api/admin/finance/marketing");
      onClose();
    }
  };
  const numField = (k: keyof typeof form, label: string) => (
    <Field label={label}><TextInput type="number" min={0} value={form[k] as string} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} /></Field>
  );
  return (
    <Drawer
      open={Boolean(campaign)}
      onClose={onClose}
      title={campaign ? `Platform metrics · ${campaign.name}` : ""}
      description="For impressions/clicks from the ad platform, or for campaigns we can't track by UTM. Tracked campaigns always use RemedialOne's own lead and payment records instead."
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <PrimaryButton busy={busy} onClick={submit}>Save</PrimaryButton>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date" className="sm:col-span-2"><TextInput type="date" value={form.metricDate} onChange={(e) => setForm((f) => ({ ...f, metricDate: e.target.value }))} /></Field>
        {numField("impressions", "Impressions")}
        {numField("clicks", "Clicks")}
        {numField("leads", "Leads (reported)")}
        {numField("qualifiedLeads", "Qualified leads")}
        {numField("demosBooked", "Demos booked")}
        {numField("demosCompleted", "Demos completed")}
        {numField("payingCustomers", "Paying customers")}
        <Field label="Attributed revenue"><MoneyInput value={form.attributedRevenueMinor} onChange={(v) => setForm((f) => ({ ...f, attributedRevenueMinor: v }))} /></Field>
      </div>
    </Drawer>
  );
}

export default function FinanceMarketingPage() {
  const { qs } = useRangeQuery();
  const { can } = usePermissions();
  const manage = can("marketing.manage");
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [open, setOpen] = useState(false);
  const [metricsFor, setMetricsFor] = useState<CampaignRow | null>(null);
  const { data, error, refresh } = useApi<Marketing>(`/api/admin/finance/marketing?${qs}`, { keepPreviousData: true });
  const { data: list } = useApi<{ campaigns: Campaign[] }>("/api/admin/finance/campaigns");
  if (error && !data) return <ErrorCard error={error} onRetry={refresh} />;
  if (!data) return <PageSkeleton />;
  const t = data.totals;
  const tiles = [
    { key: "spend", label: "Marketing spend", value: t.spendMinor, unit: "money" as const, formula: "Marketing expenses in the range (campaign-linked + unlinked)." },
    { key: "leads", label: "Attributed leads", value: t.leads, unit: "count" as const, formula: "Leads linked to a campaign (tracked) or reported for it." },
    { key: "cust", label: "New paying customers", value: t.newPayingCustomers, unit: "count" as const, formula: "Each student once, first payment inside the attribution window." },
    { key: "cpl", label: "Cost per lead", value: t.cplMinor, unit: "money" as const, formula: data.definitions.cpl },
    { key: "cac", label: "Customer acquisition cost", value: t.cacMinor, unit: "money" as const, formula: data.definitions.cac },
    { key: "rev", label: "Attributed collections", value: t.attributedRevenueMinor, unit: "money" as const, formula: "Net collections from attributed customers inside the window." },
    { key: "roas", label: "ROAS", value: t.roas, unit: "x" as const, formula: data.definitions.roas },
    { key: "roi", label: "Marketing ROI", value: t.roiPct, unit: "pct" as const, formula: data.definitions.roi },
  ];
  const byId = new Map((list?.campaigns ?? []).map((c) => [c.id, c]));
  const best = data.campaigns.filter((c) => data.best.includes(c.id));
  const poor = data.campaigns.filter((c) => data.poor.includes(c.id));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((k, i) => (
          <KpiCard key={k.key} index={i} kpi={{ ...k, comparison: null, source: "MarketingCampaign / BusinessExpense / LeadAttribution" }} />
        ))}
      </div>
      <p className="-mt-1 text-xs text-muted-2">{data.unattributedLeads.toLocaleString("en-IN")} of {data.allLeadsInRange.toLocaleString("en-IN")} leads in range have no campaign · {fmtValue(data.unlinkedMarketingSpendMinor, "money")} of spend isn’t linked to a campaign (counted in totals, not in any campaign’s ROI).</p>
      {best.length || poor.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title={<span className="inline-flex items-center gap-2"><Trophy className="h-4 w-4 text-lime-deep" aria-hidden /> Best return</span>} index={0}>
            {best.length ? <BarList rows={best.map((c) => ({ label: c.name, value: Math.round((c.roas ?? 0) * 100) / 100, hint: "× ROAS" }))} unit="x" /> : <p className="text-sm text-muted">No campaign has attributed revenue yet.</p>}
          </Panel>
          <Panel title={<span className="inline-flex items-center gap-2"><TriangleAlert className="h-4 w-4 text-warning" aria-hidden /> Needs a look</span>} index={1}>
            {poor.length ? <BarList color="#d08b00" unit="money" rows={poor.map((c) => ({ label: c.name, value: c.spendMinor, hint: c.newPayingCustomers ? `ROI ${fmtValue(c.roiPct, "pct")}` : "no paying customers" }))} /> : <p className="text-sm text-muted">Nothing stands out.</p>}
          </Panel>
        </div>
      ) : null}
      <Panel
        title="Campaigns"
        description={<>Tracked = from RemedialOne’s own leads and payments; reported = numbers entered from the ad platform. <InfoTip>{data.definitions.attribution}</InfoTip></>}
        action={manage ? <PrimaryButton onClick={() => { setEditing(null); setOpen(true); }}><Plus className="h-4 w-4" aria-hidden /> New campaign</PrimaryButton> : null}
      >
        <DataTable
          rows={data.campaigns as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.id)}
          onRowClick={manage ? (r) => { setEditing(byId.get(String(r.id)) ?? null); setOpen(true); } : undefined}
          initialSort={{ key: "spendMinor", dir: "desc" }}
          columns={[
            { key: "name", label: "Campaign", render: (r) => <span className="font-medium">{r.name as string}<span className="ml-1.5 text-xs font-normal text-muted-2">{r.channelLabel as string}</span></span> },
            { key: "status", label: "Status", render: (r) => <Badge>{r.status as string}</Badge> },
            { key: "dataBasis", label: "Data", render: (r) => <Badge tone={r.dataBasis === "tracked" ? "good" : r.dataBasis === "reported" ? "info" : "neutral"}>{r.dataBasis as string}</Badge> },
            { key: "spendMinor", label: "Spend", unit: "money" },
            { key: "leads", label: "Leads", unit: "count" },
            { key: "demosCompleted", label: "Demos", unit: "count" },
            { key: "newPayingCustomers", label: "Customers", unit: "count" },
            { key: "cplMinor", label: "CPL", unit: "money" },
            { key: "cacMinor", label: "CAC", unit: "money" },
            { key: "roas", label: "ROAS", unit: "x" },
            { key: "roiPct", label: "ROI", unit: "pct", render: (r) => <span className={(r.roiPct as number) < 0 ? "text-error" : ""}>{fmtValue(r.roiPct as number | null, "pct")}</span> },
            ...(manage
              ? [{ key: "m", label: "", align: "right" as const, render: (r: Record<string, unknown>) => <button type="button" onClick={(e) => { e.stopPropagation(); setMetricsFor(r as unknown as CampaignRow); }} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-muted hover:bg-surface-alt hover:text-ink"><BarChart2 className="h-3.5 w-3.5" aria-hidden /> Metrics</button> }]
              : []),
          ]}
          footer={["Total", "", "", fmtValue(t.spendMinor, "money"), fmtValue(t.leads, "count"), fmtValue(t.demosCompleted, "count"), fmtValue(t.newPayingCustomers, "count"), fmtValue(t.cplMinor, "money"), fmtValue(t.cacMinor, "money"), fmtValue(t.roas, "x"), fmtValue(t.roiPct, "pct"), ...(manage ? [""] : [])]}
          empty={<Empty title="No campaigns yet">Create a campaign, put its utm_campaign on your ad links, and link marketing expenses to it.</Empty>}
        />
      </Panel>
      <Panel title="By channel">
        <DataTable
          rows={data.channels as unknown as Record<string, unknown>[]}
          rowKey={(r) => String(r.key)}
          initialSort={{ key: "spendMinor", dir: "desc" }}
          columns={[
            { key: "label", label: "Channel" },
            { key: "spendMinor", label: "Spend", unit: "money" },
            { key: "leads", label: "Leads", unit: "count" },
            { key: "newPayingCustomers", label: "Customers", unit: "count" },
            { key: "attributedRevenueMinor", label: "Attributed", unit: "money" },
            { key: "cplMinor", label: "CPL", unit: "money" },
            { key: "cacMinor", label: "CAC", unit: "money" },
            { key: "roiPct", label: "ROI", unit: "pct" },
          ]}
          empty="No channel activity in this range."
        />
      </Panel>
      {list?.campaigns.length ? (
        <p className="text-xs text-muted-2">
          {list.campaigns.length} campaign(s) on record · oldest started {fmtDate(list.campaigns.map((c) => c.startDate).sort()[0])}.
        </p>
      ) : null}
      <CampaignDrawer open={open} campaign={editing} onClose={() => setOpen(false)} />
      <MetricsDrawer campaign={metricsFor} onClose={() => setMetricsFor(null)} />
    </div>
  );
}
