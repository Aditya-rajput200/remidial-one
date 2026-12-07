import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireTemplateManage } from "@/lib/communication/access.server";
import { commErrorResponse, CommunicationError } from "@/lib/communication/errors";
import { audienceEnum } from "@/lib/communication/validation";
import { loadAudienceContacts } from "@/lib/communication/audience.server";
import { getCommunicationSettings, globalVariables } from "@/lib/communication/settings.server";

const schema = z.object({
  audience: audienceEnum,
  entityId: z.string().min(1).max(100),
  contactId: z.string().min(1).max(160),
  contactType: z.string().min(1).max(40),
});

/** Loads the selected CRM recipient and WhatsApp consent for a manual draft. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireTemplateManage();
    const { id } = await context.params;
    const body = schema.parse(await request.json());
    const [template, contacts, settings] = await Promise.all([
      prisma.whatsAppTemplate.findUnique({ where: { id } }),
      loadAudienceContacts(body.audience, { entityIds: [body.entityId], recipientRole: "BOTH" }),
      getCommunicationSettings(),
    ]);
    if (!template) throw new CommunicationError("WhatsApp template not found.", 404);
    const contact = contacts.find((item) => item.contactId === body.contactId && item.contactType === body.contactType);
    if (!contact) throw new CommunicationError("That contact is no longer available in this audience.", 404);
    const preference = contact.email
      ? await prisma.communicationPreference.findUnique({ where: { email: contact.email.trim().toLowerCase() }, select: { whatsappConsent: true } })
      : null;
    const values = { ...globalVariables(settings), ...contact.vars };
    return NextResponse.json({
      contact: { name: contact.name, email: contact.email, phone: contact.phone, subtitle: contact.subtitle },
      values,
      whatsappConsent: preference?.whatsappConsent ?? null,
    });
  } catch (error) {
    return commErrorResponse(error);
  }
}
