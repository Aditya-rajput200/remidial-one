import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Key/value platform settings (AppSetting table). Reads never throw: a missing
 * row, or the table not existing yet because migration
 * 20261201180000_app_settings hasn't been deployed, both read as `null`, so
 * callers fall back to their built-in defaults.
 */

export class SettingsStorageMissingError extends Error {
  status = 503;
  constructor() {
    super("Settings storage isn't set up yet. Deploy migration 20261201180000_app_settings (npx prisma migrate deploy) and try again.");
  }
}

function isMissingTable(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : "";
  return code === "P2021" || /AppSetting.*does not exist|relation "AppSetting"/i.test(message);
}

export type SettingRead<T> = { value: T | null; storageReady: boolean; updatedAt: Date | null };

export async function readSetting<T>(key: string): Promise<SettingRead<T>> {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key } });
    return { value: (row?.value as T | undefined) ?? null, storageReady: true, updatedAt: row?.updatedAt ?? null };
  } catch (error) {
    if (!isMissingTable(error)) console.error(`[settings] failed to read "${key}"`, error);
    return { value: null, storageReady: !isMissingTable(error), updatedAt: null };
  }
}

export async function writeSetting<T>(key: string, value: T, actorId: string): Promise<void> {
  try {
    const json = value as unknown as Prisma.InputJsonValue;
    await prisma.appSetting.upsert({
      where: { key },
      create: { key, value: json, updatedById: actorId },
      update: { value: json, updatedById: actorId },
    });
  } catch (error) {
    if (isMissingTable(error)) throw new SettingsStorageMissingError();
    throw error;
  }
}
