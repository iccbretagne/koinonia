import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { getWelcomeAccess, integrationCounts, pickWelcomeEvent, todayForms, welcomeEvents } from "@/modules/integration";
import { welcomeQuerySchema } from "./contract";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const { churchId, eventId } = welcomeQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const access = await getWelcomeAccess(session, churchId);
    if (!access.manage && !access.integration && !access.msdp) throw new ApiError(404, "Introuvable");

    const now = new Date();
    const events = await welcomeEvents(churchId, now);
    const selected = events.find((e) => e.id === eventId) ?? pickWelcomeEvent(events, now);
    const [counts, forms] = await Promise.all([
      selected ? integrationCounts(selected.id) : null,
      todayForms(churchId, now),
    ]);
    return successResponse({
      events,
      eventId: selected?.id ?? null,
      counts,
      canCount: access.manage || access.integration,
      forms,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
