import "server-only";
import { SITE_NAME } from "@/lib/seo";

/**
 * There is no per-tenant "business" model in this codebase — it's a
 * single-brand platform. The AI blog prompts still need a business profile
 * block ({businessName}, {industry}, {city}, {brandVoice}), so this is the
 * one place it's defined. The dashboard setup form shows these read-only with
 * an "edit" affordance; any edits are persisted per-draft on
 * AiBlogDraft.businessContext and merged over this default at prompt time.
 */
export type BusinessProfile = {
  businessName: string;
  industry: string;
  city: string;
  brandVoice: string;
};

export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  businessName: SITE_NAME,
  industry: "online 1-to-1 remedial tuition",
  city: "India (online, nationwide)",
  brandVoice:
    "warm, plain-spoken, and encouraging — a knowledgeable teacher talking to a parent, never salesy or hype-y",
};

/** Fields a caller may override; everything else falls back to the default. */
export type BusinessContextOverride = Partial<BusinessProfile>;

export function resolveBusinessProfile(override?: BusinessContextOverride | null): BusinessProfile {
  if (!override) return DEFAULT_BUSINESS_PROFILE;
  return {
    businessName: override.businessName?.trim() || DEFAULT_BUSINESS_PROFILE.businessName,
    industry: override.industry?.trim() || DEFAULT_BUSINESS_PROFILE.industry,
    city: override.city?.trim() || DEFAULT_BUSINESS_PROFILE.city,
    brandVoice: override.brandVoice?.trim() || DEFAULT_BUSINESS_PROFILE.brandVoice,
  };
}
