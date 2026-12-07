import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireCommRead } from "@/lib/communication/access.server";
import { commErrorResponse } from "@/lib/communication/errors";
import { audienceConfigSchema, audienceEnum } from "@/lib/communication/validation";
import { resolveAudience, type AudienceConfig } from "@/lib/communication/audience.server";
import { validateFilter } from "@/lib/communication/filters";

const schema = z.object({
  audience: audienceEnum,
  audienceConfig: audienceConfigSchema,
  q: z.string().max(100).optional(),
  page: z.number().int().min(0).max(1000).default(0),
  pageSize: z.number().int().min(10).max(200).default(50),
  /** Ignore SELECTED ids (so the picker can list everyone in the filter). */
  ignoreSelection: z.boolean().optional(),
});

/** Live recipient count + a searchable page of matching contacts. */
export async function POST(request: NextRequest) {
  try {
    await requireCommRead();
    const body = schema.parse(await request.json());
    const cfg = body.audienceConfig as AudienceConfig;
    const errors = cfg.mode === "FILTERED" ? validateFilter(body.audience, cfg.filter) : [];
    const effective: AudienceConfig = body.ignoreSelection ? { ...cfg, mode: cfg.mode === "SELECTED" ? "ALL" : cfg.mode, selectedIds: undefined } : cfg;
    const contacts = errors.length ? [] : await resolveAudience(body.audience, effective);
    const q = body.q?.trim().toLowerCase();
    const searched = q
      ? contacts.filter((c) => c.name.toLowerCase().includes(q) || (c.email ?? "").toLowerCase().includes(q) || c.subtitle.toLowerCase().includes(q) || (c.phone ?? "").includes(q))
      : contacts;
    const withEmail = contacts.filter((c) => c.email).length;
    return NextResponse.json({
      errors,
      total: contacts.length,
      entities: new Set(contacts.map((c) => c.entityId)).size,
      withEmail,
      matched: searched.length,
      contacts: searched.slice(body.page * body.pageSize, (body.page + 1) * body.pageSize).map((c) => ({
        entityId: c.entityId,
        contactId: c.contactId,
        contactType: c.contactType,
        name: c.name,
        email: c.email,
        phone: c.phone,
        subtitle: c.subtitle,
      })),
    });
  } catch (error) {
    return commErrorResponse(error);
  }
}
