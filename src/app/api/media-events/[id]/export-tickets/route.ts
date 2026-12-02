import { requireAuth, resolveChurchId, hasChurchPermission, canMediaGallery } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { listEventExportTickets } from "@/modules/media";

/** GET — tickets d'export actifs de l'événement : tous pour `media:manage`, sinon les siens. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const churchId = await resolveChurchId("mediaEvent", id);
    const session = await requireAuth();
    if (!(await canMediaGallery(session, churchId))) throw new ApiError(404, "Événement introuvable");
    const manage = await hasChurchPermission(session, "media:manage", churchId);
    const tickets = await listEventExportTickets(id, manage ? {} : { createdById: session.user.id });
    return successResponse(tickets);
  } catch (error) {
    return errorResponse(error);
  }
}
