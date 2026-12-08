import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { recordAuditLog } from "@/lib/audit/log";
import { writeSetting } from "@/lib/settings/appSettings";
import { isGoogleReviewUrl, REVIEW_SETTINGS_KEY, type ReviewSettings } from "@/lib/reviews/shared";

const schema = z.object({
  googleReviewUrl: z.string().trim().max(500).nullable(),
  autoAfterDemo: z.boolean(),
  autoFirstMonth: z.boolean(),
});

export async function PUT(request: NextRequest) {
  try {
    const user = await requirePermission("settings.manage");
    const body = schema.parse(await request.json());
    const url = body.googleReviewUrl || null;
    if (url && !isGoogleReviewUrl(url)) {
      return NextResponse.json({ error: "Use the review link from your Google Business Profile (an https://g.page/… or https://search.google.com/… address)." }, { status: 400 });
    }
    const value: ReviewSettings = { googleReviewUrl: url, autoAfterDemo: body.autoAfterDemo, autoFirstMonth: body.autoFirstMonth };
    await writeSetting(REVIEW_SETTINGS_KEY, value, user.id);
    await recordAuditLog({ actorId: user.id, action: "REVIEW_SETTINGS_UPDATED", resourceType: "AppSetting", resourceId: REVIEW_SETTINGS_KEY, metadata: value });
    return NextResponse.json({ settings: value });
  } catch (error) {
    return errorResponse(error);
  }
}
