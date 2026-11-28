import type { AttributionInput } from "@/lib/validation/leads";
import type { WebsiteLeadWebhookPayload } from "@/lib/integrations/crmWebhook";

type CrmAttributionFields = Pick<
  WebsiteLeadWebhookPayload,
  "source" | "campaign" | "utmSource" | "utmMedium" | "utmCampaign" | "landingPage"
>;

/**
 * Maps client attribution onto the CRM webhook's existing columns.
 * - `source`: the first-touch channel ("google / organic", "(direct) / (none)",
 *   "chatgpt / ai-referral"). Kept low-cardinality on purpose — the CRM's
 *   "lead conversion by source" report groups by this field.
 * - `landingPage`: the page the lead CONVERTED on, which is what "leads by
 *   landing page / page family" reporting needs.
 * The first-touch landing page goes into the lead notes via describeAttribution().
 */
export function toCrmAttribution(attr: AttributionInput, fallbackSource: string): CrmAttributionFields {
  return {
    source: attr?.firstSource ?? fallbackSource,
    campaign: attr?.utmCampaign,
    utmSource: attr?.utmSource,
    utmMedium: attr?.utmMedium,
    utmCampaign: attr?.utmCampaign,
    landingPage: attr?.conversionPage ?? attr?.firstLandingPage,
  };
}

/** Compact one-line attribution summary for lead notes and notification emails. */
export function describeAttribution(attr: AttributionInput): string {
  if (!attr) return "Not captured";
  return (
    [
      attr.conversionPage ? `converted on ${attr.conversionPage}` : null,
      attr.firstSource ? `first source ${attr.firstSource}` : null,
      attr.firstLandingPage ? `first landing ${attr.firstLandingPage}` : null,
    ]
      .filter(Boolean)
      .join("; ") || "Not captured"
  );
}
