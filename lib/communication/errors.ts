import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/respond";

/** A message written for the admin on screen — safe to return as-is. */
export class CommunicationError extends Error {
  constructor(
    message: string,
    public status = 400,
    public details?: unknown,
  ) {
    super(message);
  }
}

function isMissingCommTable(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : "";
  return (
    (code === "P2021" || code === "P2022") &&
    /(EmailTemplate|WhatsAppTemplate|EmailCampaign|CampaignRecipient|EmailMessageLog|CampaignEvent|CommunicationPreference|EmailUnsubscribe|EmailAutomation|AutomationStep|AutomationExecution)/.test(message)
  ) || /relation "(EmailTemplate|EmailCampaign|EmailMessageLog|EmailAutomation|WhatsAppTemplate|EmailUnsubscribe)" does not exist/i.test(message);
}

export function commErrorResponse(error: unknown): NextResponse {
  if (error instanceof CommunicationError) {
    return NextResponse.json({ error: error.message, details: error.details }, { status: error.status });
  }
  if (isMissingCommTable(error)) {
    return NextResponse.json(
      { error: "Communication storage isn't set up yet. Deploy migration 20261206120000_communication_system (npx prisma migrate deploy) and try again." },
      { status: 503 },
    );
  }
  return errorResponse(error);
}
