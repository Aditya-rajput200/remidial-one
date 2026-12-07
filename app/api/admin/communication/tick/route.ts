import { NextResponse } from "next/server";
import { commAccess } from "@/lib/communication/access.server";
import { ForbiddenError } from "@/lib/auth/errors";
import { commErrorResponse } from "@/lib/communication/errors";
import { runCommunicationTick } from "@/lib/communication/tick.server";

export const maxDuration = 300;

/** "Process queue now" for admins — the same pass the cron runs. */
export async function POST() {
  try {
    const a = await commAccess();
    if (!a.canLeadCampaigns && !a.canAutomations) throw new ForbiddenError("Missing permission: communication.campaigns");
    return NextResponse.json(await runCommunicationTick({ budgetMs: 55_000 }));
  } catch (error) {
    return commErrorResponse(error);
  }
}
