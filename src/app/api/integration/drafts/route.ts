import { successResponse, errorResponse } from "@/lib/api-utils";
import { requireRateLimit, getClientIp } from "@/lib/rate-limit";
import { createDraft } from "@/modules/integration";
import { createDraftSchema } from "./contract";

export async function POST(request: Request) {
  try {
    requireRateLimit(request, { prefix: `integration-drafts:create:${getClientIp(request)}`, windowMs: 60_000, max: 10 });
    const { churchId } = createDraftSchema.parse(await request.json());
    return successResponse(await createDraft(churchId), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
