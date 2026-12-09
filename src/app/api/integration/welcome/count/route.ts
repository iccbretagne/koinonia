import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { eventChurchId, getWelcomeAccess, setIntegrationCount } from "@/modules/integration";
import { countSchema } from "./contract";

export async function PUT(request: Request) {
  try {
    const session = await requireAuth();
    const body = countSchema.parse(await request.json());
    // L'église qui fait foi est celle de l'événement.
    const churchId = await eventChurchId(body.eventId);
    if (!churchId) throw new ApiError(404, "Événement introuvable");
    const access = await getWelcomeAccess(session, churchId);
    if (!access.manage && !access.integration) throw new ApiError(404, "Événement introuvable");
    return successResponse(await setIntegrationCount({ ...body, churchId, userId: session.user.id! }));
  } catch (error) {
    return errorResponse(error);
  }
}
