import "server-only";
import { prisma } from "@/lib/db/prisma";
import { readSetting, writeSetting } from "@/lib/settings/appSettings";
import {
  normalizeBillingPolicy,
  normalizeBillingProfile,
  type BillingPolicy,
  type BillingProfile,
} from "@/lib/billing/policy";

export const BILLING_POLICY_KEY = "billing_policy";
export const BILLING_PROFILE_KEY = "billing_profile";

export async function getBillingPolicy(): Promise<BillingPolicy> {
  const { value } = await readSetting<unknown>(BILLING_POLICY_KEY);
  return normalizeBillingPolicy(value);
}

export async function saveBillingPolicy(raw: unknown, actorId: string): Promise<BillingPolicy> {
  const policy = normalizeBillingPolicy(raw);
  await writeSetting(BILLING_POLICY_KEY, policy, actorId);
  return policy;
}

export async function getBillingProfile(): Promise<BillingProfile> {
  const { value } = await readSetting<unknown>(BILLING_PROFILE_KEY);
  return normalizeBillingProfile(value);
}

export async function saveBillingProfile(raw: unknown, actorId: string): Promise<BillingProfile> {
  const profile = normalizeBillingProfile(raw);
  await writeSetting(BILLING_PROFILE_KEY, profile, actorId);
  return profile;
}

let readyCache: { at: number; ready: boolean } | null = null;

/**
 * Whether migration 20261203220000_fee_payment_system is applied. Checked
 * OUTSIDE any transaction before ledger work, because a failed query inside a
 * Postgres transaction aborts the whole transaction — we must never make a
 * teacher's class report fail just because the billing tables aren't there
 * yet. Cached briefly; once true it stays true for the process.
 */
export async function billingStorageReady(): Promise<boolean> {
  if (readyCache?.ready) return true;
  if (readyCache && Date.now() - readyCache.at < 60_000) return readyCache.ready;
  try {
    const rows = await prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT to_regclass('"WalletTransaction"') IS NOT NULL AND to_regclass('"TeacherEarning"') IS NOT NULL AS ok`;
    readyCache = { at: Date.now(), ready: Boolean(rows[0]?.ok) };
  } catch {
    readyCache = { at: Date.now(), ready: false };
  }
  return readyCache.ready;
}
