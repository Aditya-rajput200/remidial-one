import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

declare global {
  var __prisma: PrismaClient | undefined;
}

/**
 * pg currently treats sslmode=prefer|require|verify-ca as verify-full and
 * prints a SECURITY WARNING (shown as a console error in the Next dev
 * overlay) because pg v9 will switch those to weaker libpq semantics. Spell
 * out verify-full so behaviour stays exactly as it is today — full cert +
 * hostname verification against Neon — and the warning goes away.
 */
function pinSslMode(url: string): string {
  return url.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/i, "$1verify-full");
}

function createPrismaClient() {
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    throw new Error("DATABASE_URL is not set. See .env.example.");
  }
  const adapter = new PrismaPg({ connectionString: pinSslMode(raw) });
  return new PrismaClient({ adapter });
}

export const prisma = globalThis.__prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__prisma = prisma;
}
