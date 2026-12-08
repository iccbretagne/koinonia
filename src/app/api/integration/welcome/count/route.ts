import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { getWelcomeAccess, setIntegrationCount } from "@/modules/integration";
import { countSchema } from "./contract";

export async function PUT(request: Request) {
  try {
    const session = await requireAuth();
    const body = countSchema.parse(await request.json());
    // L'église qui fait foi est celle de l'événement.
    const event = await prisma.event.findUnique({ where: { id: body.eventId }, select: { churchId: true } });
    if (!event) throw new ApiError(404, "Événement introuvable");
    const access = await getWelcomeAccess(session, event.churchId);
    if (!access.manage && !access.integration) throw new ApiError(404, "Événement introuvable");
    const counts = await setIntegrationCount({ ...body, churchId: event.churchId, userId: session.user.id! });
    return successResponse(counts);
  } catch (error) {
    return errorResponse(error);
  }
}
