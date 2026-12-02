import { requireMediaAccess, resolveChurchId, hasChurchPermission } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-utils";
import { listEventImportTickets } from "@/modules/media";

/** GET — tickets d'import actifs de l'événement : tous pour `media:manage`, sinon les siens. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const churchId = await resolveChurchId("mediaEvent", id);
    const session = await requireMediaAccess(churchId, "PHOTOS");
    const manage = await hasChurchPermission(session, "media:manage", churchId);
    const tickets = await listEventImportTickets(id, manage ? {} : { createdById: session.user.id });
    return successResponse(tickets);
  } catch (error) {
    return errorResponse(error);
  }
}
