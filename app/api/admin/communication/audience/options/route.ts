import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireCommRead } from "@/lib/communication/access.server";
import { commErrorResponse } from "@/lib/communication/errors";
import { audienceFilterOptions } from "@/lib/communication/audience.server";

/** Dynamic filter options + headline counts per audience the user may target. */
export async function GET() {
  try {
    const access = await requireCommRead();
    const [options, leads, students, teacherLeads, applicants, onboarded] = await Promise.all([
      audienceFilterOptions(),
      prisma.counsellingRequest.count({ where: { archivedAt: null } }),
      prisma.studentProfile.count({ where: { onboardedAt: { not: null } } }),
      prisma.teacherLead.count({ where: { mentorProfileId: null } }),
      prisma.mentorProfile.count({ where: { onboardedAt: null, status: { in: ["APPLICATION", "UNDER_REVIEW", "NEEDS_CORRECTION", "VERIFIED", "REJECTED"] } } }),
      prisma.mentorProfile.count({ where: { OR: [{ onboardedAt: { not: null } }, { status: { in: ["ACTIVE", "SUSPENDED"] } }] } }),
    ]);
    return NextResponse.json({
      options,
      counts: { LEADS: leads, STUDENTS: students, TEACHERS: teacherLeads + applicants, ONBOARDED_TEACHERS: onboarded },
      allowedAudiences: access.campaignAudiences,
      can: {
        templates: access.canTemplates,
        campaigns: access.canLeadCampaigns,
        allCampaigns: access.canAllCampaigns,
        automations: access.canAutomations,
      },
    });
  } catch (error) {
    return commErrorResponse(error);
  }
}
