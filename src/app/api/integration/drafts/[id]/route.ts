import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { requireRateLimit, getClientIp } from "@/lib/rate-limit";
import { updateDraft } from "@/modules/integration";
import { updateDraftSchema } from "./contract";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireRateLimit(request, { prefix: `integration-drafts:update:${getClientIp(request)}`, windowMs: 60_000, max: 60 });
    const { id } = await params;
    const secret = request.headers.get("x-draft-secret");
    if (!secret) throw new ApiError(404, "Formulaire introuvable");
    const body = updateDraftSchema.parse(await request.json());
    await updateDraft({ id, secret, step: body.step, answers: body.answers });
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
