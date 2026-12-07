import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { commErrorResponse } from "@/lib/communication/errors";
import { loadAudienceContacts } from "@/lib/communication/audience.server";
import { getCommunicationSettings, globalVariables } from "@/lib/communication/settings.server";

/** Templates and personalized values for one lead's manual WhatsApp panel. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("leads.read");
    const { id } = await params;
    const [contacts, templates, settings, lead] = await Promise.all([
      loadAudienceContacts("LEADS", { entityIds: [id] }),
      prisma.whatsAppTemplate.findMany({
        orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
        select: { id: true, name: true, category: true, tag: true, status: true, headerText: true, body: true, footer: true, buttons: true },
      }),
      getCommunicationSettings(),
      prisma.counsellingRequest.findUnique({ where: { id }, select: { email: true, phone: true, whatsapp: true } }),
    ]);
    const contact = contacts[0];
    if (!contact || !lead) return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    const preference = lead.email
      ? await prisma.communicationPreference.findUnique({ where: { email: lead.email.trim().toLowerCase() }, select: { whatsappConsent: true } })
      : null;
    return NextResponse.json({
      templates,
      values: { ...globalVariables(settings), ...contact.vars },
      phone: lead.whatsapp || lead.phone || contact.phone,
      whatsappConsent: preference?.whatsappConsent ?? null,
    });
  } catch (error) {
    return commErrorResponse(error);
  }
}
