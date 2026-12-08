import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

type Ctx = { params: Promise<{ token: string }> };

/** Records that the family opened the Google review link (first click only). Best-effort. */
export async function POST(_request: Request, { params }: Ctx) {
  const { token } = await params;
  await prisma.parentReview.updateMany({ where: { token, googleClickedAt: null }, data: { googleClickedAt: new Date() } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
