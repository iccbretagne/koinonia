import { errorResponse, successResponse } from "@/lib/api-utils";
import { requireChurchPermission } from "@/lib/auth";
import { RATE_LIMIT_SENSITIVE, requireRateLimit } from "@/lib/rate-limit";
import { previewDelegation } from "@/modules/finance-delegation";
import { previewSchema } from "@/modules/finance-delegation/schemas";

export async function POST(request: Request) {
  try {
    const { churchId, code } = previewSchema.parse(await request.json());
    const session = await requireChurchPermission("church:settings", churchId);
    requireRateLimit(request, { prefix: `finance-delegation-code:${session.user.id}`, ...RATE_LIMIT_SENSITIVE });
    return successResponse(await previewDelegation(code, churchId));
  } catch (error) {
    return errorResponse(error);
  }
}
