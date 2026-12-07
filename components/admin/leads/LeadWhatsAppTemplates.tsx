"use client";

import { useState } from "react";
import { MessageCircle, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useApi } from "@/lib/client/apiCache";
import { WHATSAPP_RECIPIENT_TYPES } from "@/lib/communication/constants";
import { normalizeWhatsAppNumber, renderWhatsAppManualMessage } from "@/lib/communication/whatsappPayload";

type Template = {
  id: string;
  name: string;
  category: string;
  tag: string | null;
  status: "ACTIVE" | "INACTIVE" | "DRAFT";
  headerText: string | null;
  body: string;
  footer: string | null;
  buttons: { type: "QUICK_REPLY" | "URL" | "PHONE_NUMBER"; text: string; url?: string; phone?: string }[] | null;
};
type LeadTemplatesResponse = {
  templates: Template[];
  values: Record<string, string | null>;
  phone: string | null;
  whatsappConsent: boolean | null;
};

const inputClass = "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm outline-none focus:border-lime-600";
function recipientType(template: Template) {
  const key = (template.tag ?? "").trim().toUpperCase().replace(/[ -]+/g, "_");
  return WHATSAPP_RECIPIENT_TYPES.find((item) => item.key === key)?.key ?? "LEADS";
}

export function LeadWhatsAppTemplates({ leadId }: { leadId: string }) {
  const { data, error, isLoading } = useApi<LeadTemplatesResponse>(`/api/admin/leads/${leadId}/whatsapp-templates`);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Record<string, string>>>({});
  const [confirmed, setConfirmed] = useState(false);
  const leadTemplates = (data?.templates ?? []).filter((template) => recipientType(template) === "LEADS");
  const templates = leadTemplates.filter((template) => {
    const term = query.trim().toLowerCase();
    return !term || `${template.name} ${template.category} ${template.tag ?? ""} ${template.body}`.toLowerCase().includes(term);
  });
  const validPhone = normalizeWhatsAppNumber(data?.phone);

  return <section className="overflow-hidden rounded-2xl border border-border bg-white">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white"><MessageCircle className="h-5 w-5" /></span>
        <div><h2 className="font-semibold text-ink">WhatsApp Message Templates</h2><p className="text-xs text-muted">Personalized with this lead’s details · Opens WhatsApp with a draft</p></div>
      </div>
      <Button href="/admin/communication/templates" target="_blank" rel="noopener noreferrer" size="sm" variant="secondary-outline">Manage templates ↗</Button>
    </header>
    {isLoading ? <div className="p-5 text-sm text-muted">Loading WhatsApp templates…</div> : error ? <div className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"><b>WhatsApp templates could not load.</b><p className="mt-1">{error}</p></div> : <>
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface/40 px-4 py-3 sm:px-5">
        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink">All</span>
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" /><Input className="h-9 pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search templates…" /></div>
        <span className="text-xs text-muted">{templates.length} {templates.length === 1 ? "template" : "templates"}</span>
      </div>
      {data?.templates.length && data.whatsappConsent === false ? <p className="mx-4 mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-800 sm:mx-5">WhatsApp opt-out is recorded for this lead. Manual message links are disabled.</p> : data?.templates.length && data.whatsappConsent !== true ? <label className="mx-4 mt-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-xs leading-4 text-amber-900 sm:mx-5"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> I confirm this lead agreed to receive WhatsApp messages.</label> : null}
      {!validPhone && <p className="mx-4 mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-800 sm:mx-5">Add a valid WhatsApp number to the lead before sending.</p>}
      {templates.length === 0 ? <p className="p-6 text-sm text-muted">{leadTemplates.length ? "No lead templates match this search." : "No WhatsApp templates are assigned to Leads yet. Create one in Manage templates and set Send to: Leads."}</p> : <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3 sm:p-5">
        {templates.map((template) => {
          const values = { ...(data?.values ?? {}), ...(overrides[template.id] ?? {}) };
          const preview = renderWhatsAppManualMessage(template, values);
          const href = validPhone && !preview.missing.length ? `https://wa.me/${validPhone}?text=${encodeURIComponent(preview.message)}` : undefined;
          const isExpanded = expanded === template.id;
          const optedOut = data?.whatsappConsent === false;
          const consentReady = data?.whatsappConsent === true || confirmed;
          const snippet = preview.message.replace(/\s+/g, " ").trim();
          return <article key={template.id} className="rounded-xl border border-border p-3 shadow-sm">
            <div className="flex items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-ink">{template.name.replaceAll("_", " ")}</h3><div className="mt-1 flex flex-wrap gap-1.5"><span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">{(template.tag || template.category).toUpperCase()}</span><span className="rounded-full bg-surface px-2 py-0.5 text-[10px] text-muted">{template.status === "ACTIVE" ? "Active" : template.status === "DRAFT" ? "Draft" : "Inactive"}</span></div></div></div>
            <div className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50/80 p-3 text-xs leading-5 text-ink">
              <span className="mb-1 inline-flex rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-bold text-white">PREVIEW</span>
              <p className={isExpanded ? "whitespace-pre-wrap" : "line-clamp-3"}>{snippet || "Empty message"}</p>
              <button className="mt-1 text-[10px] font-semibold text-emerald-700 hover:underline" onClick={() => setExpanded(isExpanded ? null : template.id)}>{isExpanded ? "Hide full message" : "Show full message"}</button>
            </div>
            {isExpanded && <div className="mt-3 space-y-2">
              {preview.missing.map((name) => <label key={name} className="block text-xs capitalize text-muted">{name.replaceAll("_", " ")}<input className={inputClass + " mt-1"} value={overrides[template.id]?.[name] ?? ""} onChange={(event) => setOverrides((previous) => ({ ...previous, [template.id]: { ...previous[template.id], [name]: event.target.value } }))} /></label>)}
              {preview.missing.length > 0 && <p className="text-xs text-amber-800">Fill these fields to complete this message.</p>}
              {!validPhone && <p className="text-xs text-red-700">This lead has no valid WhatsApp number.</p>}
            </div>}
            <div className="mt-2">
              {href && consentReady && !optedOut ? <Button href={href} target="_blank" rel="noopener noreferrer" size="sm" className="w-full rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"><Send className="h-3.5 w-3.5" />Send via WhatsApp</Button> : preview.missing.length && !optedOut ? <Button onClick={() => setExpanded(template.id)} size="sm" variant="secondary-outline" className="w-full rounded-lg"><Send className="h-3.5 w-3.5" />Fill message details</Button> : <Button disabled size="sm" className="w-full rounded-lg bg-emerald-600 text-white"><Send className="h-3.5 w-3.5" />Send via WhatsApp</Button>}
            </div>
          </article>;
        })}
      </div>}
    </>}
  </section>;
}
