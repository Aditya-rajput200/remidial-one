import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { appUrl } from "@/lib/email/app-url";
import { demoPricingFormSchema, enrollmentOptionsSchema } from "@/lib/enrollment/config";
import {
  configHistory,
  getDemoPricing,
  getEnrollmentOptions,
  plansByClassGroup,
  saveDemoPricing,
  saveEnrollmentOptions,
} from "@/lib/enrollment/settings";
import { isRazorpayConfigured, isRazorpayTestMode, isRazorpayWebhookConfigured } from "@/lib/payments/razorpay";

/**
 * Admin → Enrollment & demos. Demo pricing and the enrollment choices are
 * money/funnel settings, so both sit behind settings.manage. Every save is
 * audited with before/after and takes effect for the next family that opens
 * /enroll (the public endpoint reads fresh from the database).
 */
async function payload() {
  const [pricing, options, history] = await Promise.all([getDemoPricing(), getEnrollmentOptions(), configHistory()]);
  const { plansByGroup, plansReady } = await plansByClassGroup(options.options.classGroups);
  return {
    pricing,
    options,
    history,
    plansByGroup: Object.fromEntries(Object.entries(plansByGroup).map(([k, v]) => [k, v.map((p) => ({ code: p.code, name: p.name, rateMinor: p.rateMinor, rateMaxMinor: p.rateMaxMinor, feeLabel: p.feeLabel }))])),
    plansReady,
    enrollUrl: appUrl("/enroll"),
    qrUrl: appUrl("/enroll?src=qr"),
    payments: { configured: isRazorpayConfigured(), webhook: isRazorpayWebhookConfigured(), testMode: isRazorpayTestMode() },
  };
}

export async function GET() {
  try {
    await requirePermission("settings.manage");
    return NextResponse.json(await payload());
  } catch (error) {
    return errorResponse(error);
  }
}

const putSchema = z.union([z.object({ pricing: demoPricingFormSchema }), z.object({ options: enrollmentOptionsSchema })]);

export async function PUT(request: NextRequest) {
  try {
    const actor = await requirePermission("settings.manage");
    const body = putSchema.parse(await request.json());
    if ("pricing" in body) await saveDemoPricing(body.pricing, actor.id);
    else await saveEnrollmentOptions(body.options, actor.id);
    return NextResponse.json(await payload());
  } catch (error) {
    return errorResponse(error);
  }
}
