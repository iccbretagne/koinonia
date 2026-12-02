import { requireAuth, resolveChurchId, hasChurchPermission } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { getImportTicket, revokeImportTicket } from "@/modules/media";

/** DELETE — révoque un ticket : son auteur, ou `media:manage` par rôle dans l'église de l'événement. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; ticketId: string }> }
) {
  try {
    const { id, ticketId } = await params;
    const churchId = await resolveChurchId("mediaEvent", id);
    const session = await requireAuth();

    const ticket = await getImportTicket(ticketId);
    if (!ticket || ticket.mediaEventId !== id) throw new ApiError(404, "Ticket introuvable");

    const allowed =
      ticket.createdById === session.user.id || (await hasChurchPermission(session, "media:manage", churchId));
    if (!allowed) throw new ApiError(403, "Accès refusé");

    await revokeImportTicket(ticket.id, session.user.id);
    return successResponse({ revoked: true });
  } catch (error) {
    return errorResponse(error);
  }
}
