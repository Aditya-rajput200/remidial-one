import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireCampaignAccess } from "@/lib/communication/access.server";
import { commErrorResponse } from "@/lib/communication/errors";
import { audienceConfigSchema, audienceEnum, emailContentSchema } from "@/lib/communication/validation";
import { previewCampaign } from "@/lib/communication/campaigns.server";
import type { AudienceConfig } from "@/lib/communication/audience.server";

const schema = z.object({
  audience: audienceEnum,
  audienceConfig: audienceConfigSchema,
  content: emailContentSchema,
  purpose: z.enum(["MARKETING", "SERVICE"]).default("MARKETING"),
});

/** Review-step numbers: eligible vs excluded (with reasons) + personalised samples. */
export async function POST(request: NextRequest) {
  try {
    const body = schema.parse(await request.json());
    await requireCampaignAccess(body.audience);
    return NextResponse.json(await previewCampaign({ ...body, audienceConfig: body.audienceConfig as AudienceConfig }));
  } catch (error) {
    return commErrorResponse(error);
  }
}
