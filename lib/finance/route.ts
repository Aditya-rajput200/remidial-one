import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import type { PermissionKey } from "@/lib/auth/permissions";
import type { User } from "@/lib/generated/prisma/client";
import { checkRateLimit, RateLimitedError } from "@/lib/security/rate-limit";
import {
  FinanceConflictError,
  FinanceNotFoundError,
  FinancePeriodLockedError,
  FinanceSetupError,
  FinanceValidationError,
  isMissingSchema,
} from "@/lib/finance/errors";
import { resolveRange, previousRange, type DateRange } from "@/lib/finance/periods";

type Ctx<P> = { user: User; request: NextRequest; params: P };

/**
 * Every finance route goes through here: authenticate, check the permission on
 * the server, rate-limit per user, run, and map domain errors to safe JSON.
 * Unexpected errors fall through to errorResponse (generic 500, logged).
 */
export function financeRoute<P = Record<string, never>>(
  permission: PermissionKey,
  handler: (ctx: Ctx<P>) => Promise<unknown>,
  opts: { limit?: number } = {},
) {
  return async (request: NextRequest, context: { params: Promise<P> }) => {
    try {
      const user = await requirePermission(permission);
      if (!checkRateLimit(`finance:${user.id}:${request.method}`, opts.limit ?? 240, 60_000)) throw new RateLimitedError();
      const params = (await context?.params) ?? ({} as P);
      const result = await handler({ user, request, params });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (error) {
      return financeErrorResponse(error);
    }
  };
}

export function financeErrorResponse(error: unknown): NextResponse {
  if (
    error instanceof FinanceValidationError ||
    error instanceof FinanceNotFoundError ||
    error instanceof FinanceConflictError ||
    error instanceof FinancePeriodLockedError ||
    error instanceof FinanceSetupError
  ) {
    return NextResponse.json({ error: error.message, code: error.name }, { status: error.status });
  }
  if (error instanceof RangeError) return NextResponse.json({ error: error.message }, { status: 400 });
  const code = (error as { code?: string } | null)?.code;
  if (code === "P2002") {
    return NextResponse.json({ error: "A record for this already exists (duplicate entries are blocked)." }, { status: 409 });
  }
  if (code === "P2025") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (isMissingSchema(error)) {
    const setup = new FinanceSetupError();
    return NextResponse.json({ error: setup.message, code: "FinanceSetupError" }, { status: 503 });
  }
  return errorResponse(error);
}

/** ?range=this_month or ?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD */
export function rangeFromRequest(request: NextRequest): { range: DateRange; previous: DateRange } {
  const sp = request.nextUrl.searchParams;
  const range = resolveRange(sp.get("range"), { from: sp.get("from"), to: sp.get("to") });
  return { range, previous: previousRange(range) };
}

export async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new FinanceValidationError("Request body must be JSON.");
  }
}

export function clientIp(request: NextRequest): string | undefined {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
}
