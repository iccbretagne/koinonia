import { errorResponse, successResponse } from "@/lib/api-utils";
import { requireChurchPermission } from "@/lib/auth";
import { RATE_LIMIT_SENSITIVE, requireRateLimit } from "@/lib/rate-limit";
import { createDelegationCode, getChurchDelegations } from "@/modules/finance-delegation";
import { createSchema, overviewQuerySchema } from "@/modules/finance-delegation/schemas";

export async function GET(request: Request) {
  try {
    const { churchId } = overviewQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    await requireChurchPermission("church:settings", churchId);
    return successResponse(await getChurchDelegations(churchId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { churchId, capabilities } = createSchema.parse(await request.json());
    const session = await requireChurchPermission("church:settings", churchId);
    requireRateLimit(request, { prefix: `finance-delegation:${session.user.id}`, ...RATE_LIMIT_SENSITIVE });
    return successResponse(await createDelegationCode(churchId, capabilities, session.user.id!), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
